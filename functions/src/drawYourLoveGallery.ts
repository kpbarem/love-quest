
import {
    onCall,
    HttpsError,
} from "firebase-functions/v2/https";

import {
    getFirestore,
    FieldValue,
} from "firebase-admin/firestore";

import { isRoomExpired } from "./wavelengthExpiration";

const db = getFirestore();

const rooms = db.collection("drawYourLoveRooms");
const gallery = db.collection("drawYourLoveGallery");

const MAX_STROKES = 400;
const MAX_DRAWING_BYTES = 750_000;

export const saveDrawYourLoveDrawing = onCall(
    { cors: true },
    async request => {
        const uid = request.auth?.uid;

        if (!uid) {
            throw new HttpsError(
                "unauthenticated",
                "Authentication required."
            );
        }

        const roomId = request.data?.roomId;
        const round = request.data?.round;

        if (
            typeof roomId !== "string" ||
            !/^[A-Za-z0-9]{20}$/.test(roomId) ||
            typeof round !== "number" ||
            !Number.isSafeInteger(round) ||
            round < 1
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid drawing."
            );
        }

        const galleryId = `${roomId}_${round}`;

        const roomRef = rooms.doc(roomId);
        const galleryRef = gallery.doc(galleryId);

        return db.runTransaction(async transaction => {
            const existing =
                await transaction.get(galleryRef);

            // Saving the same drawing twice is harmless.
            if (existing.exists) {
                const saved = existing.data()!;

                if (
                    !Array.isArray(saved.players) ||
                    !saved.players.includes(uid)
                ) {
                    throw new HttpsError(
                        "permission-denied",
                        "You cannot access this drawing."
                    );
                }

                return {
                    galleryId,
                    alreadySaved: true,
                };
            }

            const roomSnapshot =
                await transaction.get(roomRef);

            if (!roomSnapshot.exists) {
                throw new HttpsError(
                    "not-found",
                    "Room not found."
                );
            }

            const room = roomSnapshot.data()!;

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
                room.round !== round ||
                room.phase !== "reveal" ||
                room.boardId !== `round-${round}` ||
                typeof room.revealedPrompt?.en !== "string" ||
                typeof room.revealedPrompt?.ru !== "string"
            ) {
                throw new HttpsError(
                    "failed-precondition",
                    "Only finished rounds can be saved."
                );
            }

            const strokesQuery = roomRef
                .collection("boards")
                .doc(room.boardId)
                .collection("strokes")
                .orderBy("startedAt", "asc")
                .limit(MAX_STROKES + 1);

            const snapshot =
                await transaction.get(strokesQuery);

            if (snapshot.empty) {
                throw new HttpsError(
                    "failed-precondition",
                    "There is nothing to save yet."
                );
            }

            if (snapshot.size > MAX_STROKES) {
                throw new HttpsError(
                    "resource-exhausted",
                    "This drawing is too large to save."
                );
            }

            const strokes = snapshot.docs.map(document => {
                const stroke = document.data();

                if (
                    typeof stroke.color !== "string" ||
                    !/^#[0-9a-fA-F]{6}$/.test(stroke.color) ||
                    typeof stroke.width !== "number" ||
                    stroke.width < 2 ||
                    stroke.width > 25 ||
                    !Number.isFinite(stroke.width) ||
                    !Number.isSafeInteger(stroke.startedAt) ||
                    !Array.isArray(stroke.points) ||
                    stroke.points.length === 0 ||
                    stroke.points.length > 1000
                ) {
                    throw new HttpsError(
                        "failed-precondition",
                        "Invalid drawing data."
                    );
                }

                const points = stroke.points.map(
                    (point: unknown) => {
                        if (!point || typeof point !== "object") {
                            throw new HttpsError(
                                "failed-precondition",
                                "Invalid drawing point."
                            );
                        }

                        const { x, y } = point as {
                            x?: unknown;
                            y?: unknown;
                        };

                        if (
                            typeof x !== "number" ||
                            typeof y !== "number" ||
                            !Number.isFinite(x) ||
                            !Number.isFinite(y) ||
                            x < 0 ||
                            x > 800 ||
                            y < 0 ||
                            y > 500
                        ) {
                            throw new HttpsError(
                                "failed-precondition",
                                "Invalid drawing coordinates."
                            );
                        }

                        return { x, y };
                    }
                );

                return {
                    id: document.id,
                    color: stroke.color,
                    width: stroke.width,
                    startedAt: stroke.startedAt,
                    points,
                };
            });

            const strokesJson = JSON.stringify(strokes);

            if (
                Buffer.byteLength(strokesJson, "utf8") >
                MAX_DRAWING_BYTES
            ) {
                throw new HttpsError(
                    "resource-exhausted",
                    "This drawing is too large to save."
                );
            }

            transaction.create(galleryRef, {
                roomId,
                round,

                players: room.players,
                artistUid: room.artistUid,

                prompt: {
                    en: room.revealedPrompt.en,
                    ru: room.revealedPrompt.ru,
                },

                strokesJson,

                savedAt: FieldValue.serverTimestamp(),
            });

            transaction.update(roomRef, {
                savedDrawingRound: round,

                updatedAt: FieldValue.serverTimestamp(),
            });

            return {
                galleryId,
                alreadySaved: false,
            };
        });
    }
);
