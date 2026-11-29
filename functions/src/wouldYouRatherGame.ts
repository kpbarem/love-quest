import { randomInt } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
    getFirestore,
    FieldValue,
} from "firebase-admin/firestore";
import {
    ACTIVE_ROOM_MS,
    expirationFromNow,
    isRoomExpired,
} from "./wavelengthExpiration";

const db = getFirestore();

const rooms = db.collection("wouldYouRatherRooms");
const votes = db.collection("wouldYouRatherVotes");
const questions = db.collection("wouldYouRatherQuestions");
const playerHistory = db.collection("wouldYouRatherPlayerHistory");
import {
    filterUnseenQuestions
} from "./wouldYouRatherDedup";

import {
    generateQuestionsForCategory,
    openaiKey,
} from "./wouldYouRather";

const categories = [
    "random",
    "funny",
    "deep",
    "romantic",
    "spooky",
    "impossible",
    "flirty",
] as const;

type Category = typeof categories[number];
type Choice = "A" | "B";

function getContext(request: {
    auth?: { uid: string };
    data?: unknown;
}) {
    const uid = request.auth?.uid;

    if (!uid) {
        throw new HttpsError(
            "unauthenticated",
            "Authentication required."
        );
    }

    const data = request.data as
        Record<string, unknown> | undefined;

    const roomId = data?.roomId;

    if (
        typeof roomId !== "string" ||
        !/^[A-Za-z0-9]{20}$/.test(roomId)
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Invalid room ID."
        );
    }

    return { uid, roomId, data };
}

function requirePlayer(
    room: FirebaseFirestore.DocumentData,
    uid: string
) {
    if (
        !Array.isArray(room.players) ||
        !room.players.includes(uid)
    ) {
        throw new HttpsError(
            "permission-denied",
            "You are not a player in this room."
        );
    }

    if (isRoomExpired(room)) {
        throw new HttpsError(
            "failed-precondition",
            "This room has expired."
        );
    }

    if (
        room.status !== "ready" ||
        room.players.length !== 2
    ) {
        throw new HttpsError(
            "failed-precondition",
            "Waiting for the second player."
        );
    }
}

function getCategory(value: unknown): Category {
    if (
        typeof value === "string" &&
        categories.some(c => c === value)
    ) {
        return value as Category;
    }

    throw new HttpsError(
        "invalid-argument",
        "Invalid question category."
    );
}

// Load question candidates outside the room transaction.
// The room transaction will ensure only one selection wins.
async function loadCandidates(category: Category) {
    const query = category === "random"
        ? questions
        : questions.where("category", "==", category);

    const snapshot = await query.get();

    return snapshot.docs
        .filter(doc => {
            const data = doc.data();
            return (
                typeof data.a === "string" &&
                typeof data.b === "string"
            );
        })
        .map(doc => {
            const data = doc.data();

            return {
                ...data,
                id: doc.id,
                a: data.a as string,
                b: data.b as string,
                category: data.category,
            };
        });
}

// Start a round, or advance after a reveal.
// Both players may request the action, but the transaction
// prevents creating two rounds simultaneously.
export const nextWouldYouRatherRound = onCall(
    {
        cors: true,
        secrets: [openaiKey],
        timeoutSeconds: 180,
        memory: "512MiB",
    },
    async request => {
        const { uid, roomId, data } = getContext(request);

        const requestedCategory =
            data?.category === undefined
                ? undefined
                : getCategory(data.category);

        const rawExpectedRound = data?.expectedRound;
        const expectedQuestionId =
            data?.expectedQuestionId;

        if (
            typeof rawExpectedRound !== "number" ||
            !Number.isSafeInteger(rawExpectedRound) ||
            rawExpectedRound < 1
        ) {
            throw new HttpsError(
                "invalid-argument",
                "A valid expected round is required."
            );
        }

        const expectedRound: number = rawExpectedRound;

        const roomRef = rooms.doc(roomId);
        const voteRef = votes.doc(roomId);

        const initialRoom = await roomRef.get();

        if (!initialRoom.exists) {
            throw new HttpsError(
                "not-found",
                "Room not found."
            );
        }

        const initial = initialRoom.data()!;
        requirePlayer(initial, uid);

        const category = requestedCategory ??
            getCategory(initial.category ?? "random");


        async function tryAdvanceRound() {
            const allCandidates =
                await loadCandidates("random");

            const candidates = allCandidates.filter(
                question =>
                    category === "random" ||
                    question.category === category
            );

            return db.runTransaction(async transaction => {

                const roomSnap = await transaction.get(roomRef);

                if (!roomSnap.exists) {
                    throw new HttpsError(
                        "not-found",
                        "Room not found."
                    );
                }

                const room = roomSnap.data()!;
                requirePlayer(room, uid);

                const isFirstRound = !room.questionId;

                // Another player has already advanced the game.
                // Treat this as a successful no-op.
                if (
                    !isFirstRound &&
                    Number(room.round) > expectedRound
                ) {
                    return {
                        round: Number(room.round),
                        questionId: String(room.questionId),
                    };
                }

                if (Number(room.round) !== expectedRound) {
                    throw new HttpsError(
                        "failed-precondition",
                        "The round has changed. Please refresh."
                    );
                }

                if (
                    expectedQuestionId === null &&
                    room.questionId
                ) {
                    return {
                        round: Number(room.round),
                        questionId: String(room.questionId),
                    };
                }

                // The first round may start from either player.
                // Later rounds require the previous reveal.
                if (
                    !isFirstRound &&
                    room.phase !== "reveal"
                ) {
                    throw new HttpsError(
                        "failed-precondition",
                        "Both players must answer first."
                    );
                }

                const usedIds: string[] =
                    Array.isArray(room.usedQuestionIds)
                        ? room.usedQuestionIds
                        : [];

                const seenIds = new Set<string>(usedIds);

                const historySnapshots = await Promise.all(
                    (room.players as string[]).map(playerUid =>
                        transaction.get(
                            playerHistory
                                .doc(playerUid)
                                .collection("seen")
                        )
                    )
                );

                for (const snapshot of historySnapshots) {
                    for (const doc of snapshot.docs) {
                        seenIds.add(doc.id);
                    }
                }

                const unused = filterUnseenQuestions(
                    candidates,
                    allCandidates,
                    seenIds
                );

                if (unused.length === 0) {
                    return null;
                }

                const selected =
                    unused[randomInt(unused.length)];

                const nextRound = isFirstRound
                    ? 1
                    : Number(room.round ?? 1) + 1;

                for (const playerUid of room.players as string[]) {
                    const historyRef = playerHistory
                        .doc(playerUid)
                        .collection("seen")
                        .doc(selected.id);

                    transaction.set(historyRef, {
                        questionId: selected.id,
                        seenAt: FieldValue.serverTimestamp(),
                    });
                }

                // Clear private votes for the new round.
                transaction.set(voteRef, {
                    round: nextRound,
                    answers: {},
                });

                transaction.update(roomRef, {
                    round: nextRound,
                    category,
                    questionId: selected.id,
                    question: selected,
                    phase: "answering",
                    answeredUids: [],
                    revealedAnswers: null,
                    usedQuestionIds: [
                        ...usedIds,
                        selected.id,
                    ],
                    updatedAt: FieldValue.serverTimestamp(),
                    expiresAt: expirationFromNow(ACTIVE_ROOM_MS),
                });


                return {
                    round: nextRound,
                    questionId: selected.id,
                };
            });
        }

        // First try the existing question library.
        const existingRound = await tryAdvanceRound();

        if (existingRound) {
            return existingRound;
        }

        // The selected category has been exhausted.
        const generationCategories = categories.filter(
            c => c !== "random"
        );

        const generationCategory =
            category === "random"
                ? generationCategories[
                randomInt(generationCategories.length)
                ]
                : category;

        console.info(
            "Generating fresh online WYR questions",
            {
                roomId,
                category: generationCategory,
            }
        );

        // Generate outside the Firestore transaction.
        try {
            await generateQuestionsForCategory(
                generationCategory
            );
        } catch (error) {
            // Another player may have advanced the game
            // or generated questions concurrently.
            const concurrentRound = await tryAdvanceRound();

            if (concurrentRound) {
                return concurrentRound;
            }

            throw error;
        }

        // Reload the library and retry selection.
        const generatedRound = await tryAdvanceRound();

        if (generatedRound) {
            return generatedRound;
        }

        throw new HttpsError(
            "resource-exhausted",
            "No fresh questions are available yet. " +
            "Please try again or select another category."
        );
    }
);


// Submit a private answer.
// Votes remain in a separate collection until both
// players have answered.
export const submitWouldYouRatherAnswer = onCall(
    { cors: true },
    async request => {
        const { uid, roomId, data } = getContext(request);

        const choice = data?.choice;
        const submittedRound = data?.round;

        const submittedQuestionId = data?.questionId;

        if (
            submittedQuestionId !== undefined &&
            (
                typeof submittedQuestionId !== "string" ||
                submittedQuestionId.length === 0 ||
                submittedQuestionId.length > 150
            )
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid question ID."
            );
        }

        if (choice !== "A" && choice !== "B") {
            throw new HttpsError(
                "invalid-argument",
                "Answer must be A or B."
            );
        }

        if (
            typeof submittedRound !== "number" ||
            !Number.isSafeInteger(submittedRound) ||
            submittedRound < 1
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid round."
            );
        }

        const roomRef = rooms.doc(roomId);
        const voteRef = votes.doc(roomId);

        return db.runTransaction(async transaction => {
            const roomSnap = await transaction.get(roomRef);
            const voteSnap = await transaction.get(voteRef);

            if (!roomSnap.exists) {
                throw new HttpsError(
                    "not-found",
                    "Room not found."
                );
            }

            const room = roomSnap.data()!;
            requirePlayer(room, uid);

            const voteData = voteSnap.data();

            if (
                room.round !== submittedRound ||
                !room.questionId ||
                (
                    submittedQuestionId !== undefined &&
                    room.questionId !== submittedQuestionId
                )
            ) {
                console.warn("WYR round/question mismatch", {
                    roomId,
                    submittedRound,
                    currentRound: room.round,
                    submittedQuestionId,
                    currentQuestionId: room.questionId,
                    phase: room.phase,
                });

                throw new HttpsError(
                    "failed-precondition",
                    "The question has changed."
                );
            }

            if (voteData?.round !== room.round) {
                throw new HttpsError(
                    "failed-precondition",
                    "Round state is not initialized."
                );
            }

            const answers: Record<string, Choice> = {
                ...(voteData?.answers ?? {}),
            };

            // A repeated submission of the same answer
            // is acknowledged without modifying the score.
            if (answers[uid] === choice) {
                return {
                    accepted: true,
                    revealed: room.phase === "reveal",
                };
            }

            if (answers[uid]) {
                throw new HttpsError(
                    "already-exists",
                    "You have already answered."
                );
            }

            if (room.phase !== "answering") {
                console.warn("WYR round closed", {
                    roomId,
                    submittedRound,
                    currentRound: room.round,
                    questionId: room.questionId,
                    phase: room.phase,
                });

                throw new HttpsError(
                    "failed-precondition",
                    "This round is not accepting answers."
                );
            }



            answers[uid] = choice;

            const answeredUids = room.players.filter(
                (playerUid: string) => !!answers[playerUid]
            );

            const bothAnswered = answeredUids.length === 2;

            transaction.update(voteRef, {
                answers,
            });

            if (bothAnswered) {
                const [firstUid, secondUid] = room.players;

                const firstChoice = answers[firstUid];
                const secondChoice = answers[secondUid];

                const agreed = firstChoice === secondChoice;

                const previousAgreements =
                    Number(room.agreements ?? 0);

                transaction.update(roomRef, {
                    phase: "reveal",
                    answeredUids,
                    revealedAnswers: {
                        [firstUid]: firstChoice,
                        [secondUid]: secondChoice,
                    },
                    agreements:
                        previousAgreements + (agreed ? 1 : 0),
                    updatedAt: FieldValue.serverTimestamp(),
                });
            } else {
                transaction.update(roomRef, {
                    answeredUids,
                    updatedAt: FieldValue.serverTimestamp(),
                });
            }

            return {
                accepted: true,
                revealed: bothAnswered,
            };
        });
    }
);



export const nextSoloWouldYouRatherQuestion = onCall(
    { cors: true },
    async request => {
        const uid = request.auth?.uid;

        if (!uid) {
            throw new HttpsError(
                "unauthenticated",
                "Authentication required."
            );
        }

        const category = getCategory(request.data?.category);

        const batchSize = request.data?.batchSize ?? 1;

        if (
            typeof batchSize !== "number" ||
            !Number.isInteger(batchSize) ||
            batchSize < 1 ||
            batchSize > 20
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid batch size."
            );
        }

        // Preserve exclusions from the existing browser history.
        const legacySeenIds: unknown =
            request.data?.legacySeenIds ?? [];

        if (
            !Array.isArray(legacySeenIds) ||
            legacySeenIds.length > 10000 ||
            !legacySeenIds.every(id => typeof id === "string")
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid question history."
            );
        }

        const allCandidates = await loadCandidates("random");

        const candidates = allCandidates.filter(candidate => {
            if (
                category !== "random" &&
                candidate.category !== category
            ) {
                return false;
            }
            const q: FirebaseFirestore.DocumentData = candidate;

            return (
                typeof q.explanation === "string" &&
                typeof q.predictedA === "number" &&
                Number.isFinite(q.predictedA) &&
                q.predictedA >= 0 &&
                q.predictedA <= 100 &&
                q.category !== "random" &&
                categories.some(c => c === q.category)
            );
        });

        const historyRef = playerHistory
            .doc(uid)
            .collection("seen");

        return db.runTransaction(async transaction => {
            const historySnapshot =
                await transaction.get(historyRef);

            const seenIds = new Set<string>(
                legacySeenIds as string[]
            );

            for (const doc of historySnapshot.docs) {
                seenIds.add(doc.id);
            }

            const unused = filterUnseenQuestions(
                candidates,
                allCandidates,
                seenIds
            );

            if (unused.length === 0) {
                return {
                    question: null,
                    questions: [],
                };
            }


            const selectedQuestions = [];
            const available = [...unused];

            const count = Math.min(batchSize, available.length);

            for (let i = 0; i < count; i++) {
                const index = randomInt(available.length);
                const [selected] = available.splice(index, 1);

                transaction.set(
                    historyRef.doc(selected.id),
                    {
                        questionId: selected.id,
                        seenAt: FieldValue.serverTimestamp(),
                    }
                );

                const q: FirebaseFirestore.DocumentData = selected;

                selectedQuestions.push({
                    id: selected.id,
                    category: q.category,
                    a: q.a,
                    b: q.b,
                    predictedA: q.predictedA,
                    explanation: q.explanation,
                    ...(q.ru &&
                        typeof q.ru.a === "string" &&
                        typeof q.ru.b === "string" &&
                        typeof q.ru.explanation === "string"
                        ? { ru: q.ru }
                        : {}),
                });
            }

            return {
                question: selectedQuestions[0] ?? null,
                questions: selectedQuestions,
            };

        });
    }
);

