
import { httpsCallable } from "firebase/functions";

import {
    functions,
    ensureAnonymousAuth,
} from "./firebase";

const SEEN_KEY = "lovequest-wyr-seen-v1";

type MigrationResult = {
    imported: number;
    roomsScanned: number;
    historicalQuestions: number;
};

const syncHistory = httpsCallable<
    { legacySeenIds: string[] },
    MigrationResult
>(
    functions,
    "syncWouldYouRatherHistory",
    { timeout: 130000 }
);

const migrations = new Map<string, Promise<void>>();

function readLegacySeenIds(): string[] {
    try {
        const value: unknown = JSON.parse(
            localStorage.getItem(SEEN_KEY) || "[]"
        );

        if (!Array.isArray(value)) {
            return [];
        }

        return value.filter(
            (id): id is string =>
                typeof id === "string" &&
                /^[A-Za-z0-9]{20}$|^[a-f0-9]{64}$/.test(id)
        );
    } catch {
        return [];
    }
}

export async function ensureWouldYouRatherHistory():
    Promise<void> {

    const user = await ensureAnonymousAuth();

    const existing = migrations.get(user.uid);

    if (existing) {
        return existing;
    }

    const migration = syncHistory({
        legacySeenIds: readLegacySeenIds(),
    })
        .then(({ data }) => {
            console.info(
                "Would You Rather history synced:",
                data
            );
        })
        .catch(error => {
            // Allow another attempt if migration fails.
            migrations.delete(user.uid);
            throw error;
        });

    migrations.set(user.uid, migration);

    return migration;
}
