
import {
    onCall,
    HttpsError,
} from "firebase-functions/v2/https";

import {
    getFirestore,
    FieldValue,
} from "firebase-admin/firestore";

const db = getFirestore();

const rooms = db.collection("wouldYouRatherRooms");

const playerHistory = db.collection(
    "wouldYouRatherPlayerHistory"
);

function isValidQuestionId(
    value: unknown
): value is string {
    return (
        typeof value === "string" &&
        /^[A-Za-z0-9]{20}$|^[a-f0-9]{64}$/.test(value)
    );
}

export const syncWouldYouRatherHistory = onCall(
    { cors: true, timeoutSeconds: 120 },
    async request => {
        const uid = request.auth?.uid;

        if (!uid) {
            throw new HttpsError(
                "unauthenticated",
                "Authentication required."
            );
        }

        const legacySeenIds: unknown =
            request.data?.legacySeenIds ?? [];

        if (
            !Array.isArray(legacySeenIds) ||
            legacySeenIds.length > 10000 ||
            !legacySeenIds.every(isValidQuestionId)
        ) {
            throw new HttpsError(
                "invalid-argument",
                "Invalid question history."
            );
        }

        const seenIds = new Set<string>(
            legacySeenIds
        );

        // Find previous online rooms containing
        // the authenticated player.
        const roomSnapshot = await rooms
            .where("players", "array-contains", uid)
            .get();

        for (const doc of roomSnapshot.docs) {
            const room = doc.data();

            if (!Array.isArray(room.usedQuestionIds)) {
                continue;
            }

            for (const id of room.usedQuestionIds) {
                if (isValidQuestionId(id)) {
                    seenIds.add(id);
                }
            }
        }

        const historyRef = playerHistory
            .doc(uid)
            .collection("seen");

        const ids = [...seenIds];
        const CHUNK_SIZE = 200;

        let imported = 0;

        for (
            let offset = 0;
            offset < ids.length;
            offset += CHUNK_SIZE
        ) {
            const chunk = ids.slice(
                offset,
                offset + CHUNK_SIZE
            );

            const refs = chunk.map(
                id => historyRef.doc(id)
            );

            const added = await db.runTransaction(
                async transaction => {
                    const snapshots =
                        await transaction.getAll(...refs);

                    let count = 0;

                    for (const snapshot of snapshots) {
                        // Never overwrite existing history.
                        if (snapshot.exists) continue;

                        transaction.create(snapshot.ref, {
                            questionId: snapshot.id,
                            seenAt: FieldValue.serverTimestamp(),
                            migrated: true,
                        });

                        count++;
                    }

                    return count;
                }
            );

            imported += added;
        }

        return {
            imported,
            roomsScanned: roomSnapshot.size,
            historicalQuestions: seenIds.size,
        };
    }
);
