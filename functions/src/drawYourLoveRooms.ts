
import {
    onCall,
    HttpsError,
} from "firebase-functions/v2/https";

import {
    getFirestore,
    FieldValue,
} from "firebase-admin/firestore";

import {
    WAITING_ROOM_MS,
    ACTIVE_ROOM_MS,
    expirationFromNow,
    isRoomExpired,
} from "./wavelengthExpiration";

const db = getFirestore();

const rooms = db.collection("drawYourLoveRooms");

function requireUser(uid: string | undefined): string {
    if (!uid) {
        throw new HttpsError(
            "unauthenticated",
            "Authentication required."
        );
    }

    return uid;
}

export const createDrawYourLoveRoom = onCall(
    { cors: true },
    async request => {
        const uid = requireUser(request.auth?.uid);

        const roomRef = rooms.doc();

        await roomRef.set({
            players: [uid],
            hostUid: uid,
            guestUid: null,

            status: "waiting",
            phase: "lobby",

            round: 0,
            artistUid: uid,
            category: "random",

            score: 0,

            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            expiresAt: expirationFromNow(WAITING_ROOM_MS),
        });

        return {
            roomId: roomRef.id,
            playerNumber: 1,
        };
    }
);

export const joinDrawYourLoveRoom = onCall(
    { cors: true },
    async request => {
        const uid = requireUser(request.auth?.uid);

        const roomId = request.data?.roomId;

        if (
            typeof roomId !== "string" ||
            !/^[A-Za-z0-9]{20}$/.test(roomId)
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid room invitation."
            );
        }

        const roomRef = rooms.doc(roomId);

        const playerNumber = await db.runTransaction(
            async transaction => {
                const snapshot =
                    await transaction.get(roomRef);

                if (!snapshot.exists) {
                    throw new HttpsError(
                        "not-found",
                        "This room does not exist."
                    );
                }

                const room = snapshot.data()!;

                const players = room.players as string[];

                if (isRoomExpired(room)) {
                    throw new HttpsError(
                        "failed-precondition",
                        "This invitation has expired."
                    );
                }

                // Existing players can reconnect.
                if (players.includes(uid)) {
                    return players.indexOf(uid) + 1;
                }

                // Only one additional player may join.
                if (
                    players.length !== 1 ||
                    room.status !== "waiting"
                ) {
                    throw new HttpsError(
                        "failed-precondition",
                        "This room is full."
                    );
                }

                transaction.update(roomRef, {
                    players: [players[0], uid],
                    guestUid: uid,
                    status: "ready",

                    updatedAt:
                        FieldValue.serverTimestamp(),

                    expiresAt:
                        expirationFromNow(ACTIVE_ROOM_MS),
                });

                return 2;
            }
        );

        return {
            roomId,
            playerNumber,
        };
    }
);
