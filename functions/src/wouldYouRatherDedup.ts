
import { createHash } from "node:crypto";

export function normalizeOption(text: string): string {
    return text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

export function questionContentKey(
    a: string,
    b: string
): string {
    const options = [
        normalizeOption(a),
        normalizeOption(b),
    ].sort();

    return createHash("sha256")
        .update(JSON.stringify(options))
        .digest("hex");
}



type QuestionIdentity = {
    id: string;
    a: string;
    b: string;
};

export function filterUnseenQuestions<
    T extends QuestionIdentity
>(
    candidates: T[],
    allQuestions: QuestionIdentity[],
    seenIds: Set<string>
): T[] {
    const seenKeys = new Set<string>();

    // Convert previously seen IDs into content keys.
    for (const question of allQuestions) {
        if (seenIds.has(question.id)) {
            seenKeys.add(
                questionContentKey(
                    question.a,
                    question.b
                )
            );
        }
    }

    const eligibleKeys = new Set<string>();

    return candidates.filter(question => {
        if (seenIds.has(question.id)) {
            return false;
        }

        const key = questionContentKey(
            question.a,
            question.b
        );

        if (
            seenKeys.has(key) ||
            eligibleKeys.has(key)
        ) {
            return false;
        }

        eligibleKeys.add(key);

        return true;
    });
}

