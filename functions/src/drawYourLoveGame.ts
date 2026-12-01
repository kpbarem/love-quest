
import {
    onCall,
    HttpsError,
} from "firebase-functions/v2/https";

import {
    getFirestore,
    FieldValue,
    type Transaction,
    type DocumentReference,
    type DocumentData,
} from "firebase-admin/firestore";

import {
    ACTIVE_ROOM_MS,
    expirationFromNow,
    isRoomExpired,
} from "./wavelengthExpiration";

import {
    drawCategories,
    selectDrawPrompt,
    getDrawPrompt,
    matchesDrawPrompt,
    type DrawCategory,
    type DrawPrompt,
} from "./drawYourLovePrompts";

const db = getFirestore();

const rooms = db.collection("drawYourLoveRooms");
const secrets = db.collection("drawYourLoveSecrets");
const histories = db.collection("drawYourLovePlayerHistory");

type Category = DrawCategory | "random";

type Guess = {
    id: string;
    text: string;
};

type RevealReason =
    | "correct"
    | "accepted"
    | "skipped";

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

    const data = (
        request.data ?? {}
    ) as Record<string, unknown>;

    const roomId = data.roomId;

    if (
        typeof roomId !== "string" ||
        !/^[A-Za-z0-9]{20}$/.test(roomId)
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Invalid room ID."
        );
    }

    return {
        uid,
        data,
        roomId,
        roomRef: rooms.doc(roomId),
        secretRef: secrets.doc(roomId),
    };
}

function getCategory(value: unknown): Category {
    if (
        value === "random" ||
        drawCategories.some(category => category === value)
    ) {
        return value as Category;
    }

    throw new HttpsError(
        "invalid-argument",
        "Invalid drawing category."
    );
}

function getRound(
    value: unknown,
    minimum = 1
): number {
    if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < minimum
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Invalid round."
        );
    }

    return value;
}

async function readRoom(
    transaction: Transaction,
    roomRef: DocumentReference,
    uid: string
): Promise<DocumentData> {
    const snapshot = await transaction.get(roomRef);

    if (!snapshot.exists) {
        throw new HttpsError(
            "not-found",
            "Room not found."
        );
    }

    const room = snapshot.data()!;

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

    return room;
}

async function readPrompt(
    transaction: Transaction,
    secretRef: DocumentReference,
    round: number
): Promise<DrawPrompt> {
    const snapshot =
        await transaction.get(secretRef);

    const secret = snapshot.data();

    if (
        !secret ||
        secret.round !== round ||
        typeof secret.promptId !== "string"
    ) {
        throw new HttpsError(
            "failed-precondition",
            "The prompt is not initialized."
        );
    }

    const prompt = getDrawPrompt(secret.promptId);

    if (!prompt) {
        throw new HttpsError(
            "not-found",
            "Prompt not found."
        );
    }

    return prompt;
}

function requireCurrentRound(
    room: DocumentData,
    round: number
) {
    if (room.round !== round) {
        throw new HttpsError(
            "failed-precondition",
            "The round has changed."
        );
    }
}

function finishRound(
    transaction: Transaction,
    roomRef: DocumentReference,
    room: DocumentData,
    prompt: DrawPrompt,
    reason: RevealReason,
    lastGuess: Guess | null
) {
    const points = reason === "skipped" ? 0 : 10;

    transaction.update(roomRef, {
        phase: "reveal",

        revealedPrompt: {
            en: prompt.en,
            ru: prompt.ru,
        },

        revealReason: reason,
        lastGuess,
        points,

        score: Number(room.score ?? 0) + points,

        updatedAt: FieldValue.serverTimestamp(),

        expiresAt:
            expirationFromNow(ACTIVE_ROOM_MS),
    });
}

// Start the first round or advance after a reveal.
export const startDrawYourLoveRound = onCall(
    { cors: true },
    async request => {
        const {
            uid,
            data,
            roomRef,
            secretRef,
        } = getContext(request);

        const expectedRound =
            getRound(data.expectedRound, 0);

        const category =
            getCategory(data.category ?? "random");

        return db.runTransaction(async transaction => {
            const room = await readRoom(
                transaction,
                roomRef,
                uid
            );

            // The other player already started
            // the next round.
            if (room.round > expectedRound) {
                return { round: room.round };
            }

            requireCurrentRound(
                room,
                expectedRound
            );

            if (
                room.phase !== "lobby" &&
                room.phase !== "reveal"
            ) {
                throw new HttpsError(
                    "failed-precondition",
                    "Finish the current round first."
                );
            }

            const players = room.players as string[];

            const historyRefs = players.map(
                playerUid => histories.doc(playerUid)
            );

            const historySnapshots =
                await transaction.getAll(...historyRefs);

            const seenByPlayer = historySnapshots.map(
                snapshot => {
                    const saved =
                        snapshot.data()?.seenIds;

                    return Array.isArray(saved)
                        ? saved.filter(
                            (id: unknown): id is string =>
                                typeof id === "string"
                        )
                        : [];
                }
            );

            const seenIds = new Set<string>(
                seenByPlayer.flat()
            );

            const prompt = selectDrawPrompt(
                category,
                seenIds
            );

            if (!prompt) {
                throw new HttpsError(
                    "resource-exhausted",
                    "No unseen prompts remain in this category."
                );
            }

            const nextRound = expectedRound + 1;

            // Round 1: Player 1 draws.
            // Round 2: Player 2 draws.
            const artistUid =
                players[(nextRound - 1) % 2];

            // Store the prompt in a private document.
            transaction.set(secretRef, {
                round: nextRound,
                promptId: prompt.id,

                updatedAt:
                    FieldValue.serverTimestamp(),

                expiresAt:
                    expirationFromNow(ACTIVE_ROOM_MS),
            });

            // Record the prompt for both players.
            historyRefs.forEach((ref, index) => {
                transaction.set(
                    ref,
                    {
                        seenIds: [
                            ...new Set([
                                ...seenByPlayer[index],
                                prompt.id,
                            ]),
                        ],

                        updatedAt:
                            FieldValue.serverTimestamp(),
                    },
                    { merge: true }
                );
            });

            transaction.update(roomRef, {
                round: nextRound,
                artistUid,
                category,

                boardId: `round-${nextRound}`,

                phase: "drawing",

                lastGuess: null,
                revealedPrompt: null,
                revealReason: null,
                points: 0,

                updatedAt:
                    FieldValue.serverTimestamp(),

                expiresAt:
                    expirationFromNow(ACTIVE_ROOM_MS),
            });

            return {
                round: nextRound,
            };
        });
    }
);

// Only the current artist can retrieve the prompt.
export const getDrawYourLovePrompt = onCall(
    { cors: true },
    async request => {
        const {
            uid,
            data,
            roomRef,
            secretRef,
        } = getContext(request);

        const round = getRound(data.round);

        return db.runTransaction(async transaction => {
            const room = await readRoom(
                transaction,
                roomRef,
                uid
            );

            requireCurrentRound(room, round);

            if (room.artistUid !== uid) {
                throw new HttpsError(
                    "permission-denied",
                    "Only the artist can see the prompt."
                );
            }

            if (room.phase !== "drawing") {
                throw new HttpsError(
                    "failed-precondition",
                    "There is no active drawing round."
                );
            }

            const prompt = await readPrompt(
                transaction,
                secretRef,
                round
            );

            return {
                en: prompt.en,
                ru: prompt.ru,
            };
        });
    }
);

// Only the guesser may submit an answer.
export const submitDrawYourLoveGuess = onCall(
    { cors: true },
    async request => {
        const {
            uid,
            data,
            roomRef,
            secretRef,
        } = getContext(request);

        const round = getRound(data.round);

        const rawGuess = data.guess;
        const guessId = data.guessId;

        if (
            typeof rawGuess !== "string" ||
            rawGuess.trim().length === 0 ||
            rawGuess.length > 160 ||
            typeof guessId !== "string" ||
            guessId.length === 0 ||
            guessId.length > 100
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid guess."
            );
        }

        const guess: Guess = {
            id: guessId,
            text: rawGuess.trim(),
        };

        return db.runTransaction(async transaction => {
            const room = await readRoom(
                transaction,
                roomRef,
                uid
            );

            requireCurrentRound(room, round);

            if (room.artistUid === uid) {
                throw new HttpsError(
                    "permission-denied",
                    "The artist cannot submit guesses."
                );
            }

            // A retry of a successful guess should
            // not increment the score twice.
            if (
                room.phase === "reveal" &&
                room.lastGuess?.id === guess.id &&
                room.lastGuess?.text === guess.text &&
                room.revealReason !== "skipped"
            ) {
                return { correct: true };
            }

            if (room.phase !== "drawing") {
                throw new HttpsError(
                    "failed-precondition",
                    "This round has ended."
                );
            }

            // A repeated incorrect submission is
            // also treated as a harmless no-op.
            if (
                room.lastGuess?.id === guess.id &&
                room.lastGuess?.text === guess.text
            ) {
                return { correct: false };
            }

            const prompt = await readPrompt(
                transaction,
                secretRef,
                round
            );

            const correct = matchesDrawPrompt(
                prompt,
                guess.text
            );

            if (correct) {
                finishRound(
                    transaction,
                    roomRef,
                    room,
                    prompt,
                    "correct",
                    guess
                );
            } else {
                transaction.update(roomRef, {
                    lastGuess: guess,

                    updatedAt:
                        FieldValue.serverTimestamp(),
                });
            }

            return { correct };
        });
    }
);

// The artist may accept the latest guess or skip.
export const resolveDrawYourLoveRound = onCall(
    { cors: true },
    async request => {
        const {
            uid,
            data,
            roomRef,
            secretRef,
        } = getContext(request);

        const round = getRound(data.round);
        const action = data.action;
        const guessId = data.guessId;

        if (
            action !== "accept" &&
            action !== "skip"
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid round action."
            );
        }

        return db.runTransaction(async transaction => {
            const room = await readRoom(
                transaction,
                roomRef,
                uid
            );

            requireCurrentRound(room, round);

            if (room.artistUid !== uid) {
                throw new HttpsError(
                    "permission-denied",
                    "Only the artist may resolve the round."
                );
            }

            if (room.phase === "reveal") {
                return { success: true };
            }

            if (room.phase !== "drawing") {
                throw new HttpsError(
                    "failed-precondition",
                    "There is no active drawing round."
                );
            }

            const lastGuess =
                (room.lastGuess ?? null) as Guess | null;

            if (
                action === "accept" &&
                (
                    !lastGuess ||
                    lastGuess.id !== guessId
                )
            ) {
                throw new HttpsError(
                    "failed-precondition",
                    "The latest guess has changed."
                );
            }

            const prompt = await readPrompt(
                transaction,
                secretRef,
                round
            );

            finishRound(
                transaction,
                roomRef,
                room,
                prompt,
                action === "accept"
                    ? "accepted"
                    : "skipped",
                lastGuess
            );

            return { success: true };
        });
    }
);
