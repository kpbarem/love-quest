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
        ? questions.limit(200)
        : questions
            .where("category", "==", category)
            .limit(200);

    const snapshot = await query.get();

    return snapshot.docs
        .filter(doc => {
            const data = doc.data();
            return (
                typeof data.a === "string" &&
                typeof data.b === "string"
            );
        })
        .map(doc => ({
            id: doc.id,
            ...doc.data(),
        }));
}

// Start a round, or advance after a reveal.
// Both players may request the action, but the transaction
// prevents creating two rounds simultaneously.
export const nextWouldYouRatherRound = onCall(
    { cors: true },
    async request => {
        const { uid, roomId, data } = getContext(request);

        const requestedCategory =
            data?.category === undefined
                ? undefined
                : getCategory(data.category);

        const expectedRound = data?.expectedRound;

        if (
            typeof expectedRound !== "number" ||
            !Number.isSafeInteger(expectedRound) ||
            expectedRound < 1
        ) {
            throw new HttpsError(
                "invalid-argument",
                "A valid expected round is required."
            );
        }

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

        const candidates = await loadCandidates(category);

        if (candidates.length === 0) {
            throw new HttpsError(
                "not-found",
                "No questions available in this category."
            );
        }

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

            // Only the first player to win the transaction
            // can advance the shared round.
            const usedIds: string[] =
                Array.isArray(room.usedQuestionIds)
                    ? room.usedQuestionIds
                    : [];

            const unused = candidates.filter(
                question => !usedIds.includes(question.id)
            );

            if (unused.length === 0) {
                throw new HttpsError(
                    "resource-exhausted",
                    "All available questions have been used."
                );
            }

            const selected =
                unused[randomInt(unused.length)];

            const nextRound = isFirstRound
                ? 1
                : Number(room.round ?? 1) + 1;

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

            if (
                room.phase !== "answering" ||
                !room.questionId ||
                room.round !== submittedRound
            ) {
                throw new HttpsError(
                    "failed-precondition",
                    "This round is not accepting answers."
                );
            }

            const voteData = voteSnap.data();

            if (voteData?.round !== room.round) {
                throw new HttpsError(
                    "failed-precondition",
                    "Round state is not initialized."
                );
            }

            const answers: Record<string, Choice> = {
                ...(voteData?.answers ?? {}),
            };

            if (answers[uid]) {
                throw new HttpsError(
                    "already-exists",
                    "You have already answered."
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
