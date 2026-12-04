
import {
    useEffect,
    useRef,
    useState,
} from "react";

import { httpsCallable } from "firebase/functions";

import { functions } from "../lib/firebase";

import DrawYourLoveSharedBoard
    from "./DrawYourLoveSharedBoard";

type Language = "en" | "ru";

type Category =
    | "random"
    | "classic"
    | "funny"
    | "romantic"
    | "spooky"
    | "impossible";

type Prompt = {
    en: string;
    ru: string;
};

type Guess = {
    id: string;
    text: string;
};

export type DrawRoundState = {
    round: number;

    phase: "lobby" | "drawing" | "reveal";

    category: string;
    score: number;

    boardId?: string;
    points?: number;

    lastGuess?: Guess | null;
    revealedPrompt?: Prompt | null;

    revealReason?:
    | "correct"
    | "accepted"
    | "skipped"
    | null;

    savedDrawingRound?: number;
};

type Props = {
    roomId: string;
    room: DrawRoundState;
    isArtist: boolean;
    language: Language;
};

const startRound = httpsCallable<
    {
        roomId: string;
        expectedRound: number;
        category: Category;
    },
    { round: number }
>(functions, "startDrawYourLoveRound");

const getPrompt = httpsCallable<
    {
        roomId: string;
        round: number;
    },
    Prompt
>(functions, "getDrawYourLovePrompt");

const submitGuess = httpsCallable<
    {
        roomId: string;
        round: number;
        guessId: string;
        guess: string;
    },
    { correct: boolean }
>(functions, "submitDrawYourLoveGuess");

const resolveRound = httpsCallable<
    {
        roomId: string;
        round: number;
        action: "accept" | "skip";
        guessId?: string;
    },
    { success: boolean }
>(functions, "resolveDrawYourLoveRound");

const saveDrawing = httpsCallable<
    {
        roomId: string;
        round: number;
    },
    {
        galleryId: string;
        alreadySaved: boolean;
    }
>(functions, "saveDrawYourLoveDrawing");

const categories: {
    id: Category;
    en: string;
    ru: string;
}[] = [
        { id: "random", en: "Random", ru: "Случайные" },
        { id: "classic", en: "Classic", ru: "Классика" },
        { id: "funny", en: "Funny", ru: "Смешные" },
        { id: "romantic", en: "Romantic", ru: "Романтика" },
        { id: "spooky", en: "Spooky", ru: "Жуткие" },
        { id: "impossible", en: "Impossible", ru: "Невозможные" },
    ];

const text = {
    en: {
        round: "Round",
        score: "Team score",
        category: "Category",
        start: "Start Game",
        next: "Next Round",
        secret: "Your secret prompt",
        guessing: "Guess the drawing!",
        loading: "Loading prompt...",
        retry: "Try again",
        guessPlaceholder: "Your guess...",
        submit: "Submit Guess",
        latestGuess: "Latest guess",
        accept: "Accept Guess",
        skip: "Skip Round",
        correct: "Correct!",
        skipped: "Round skipped",
        answer: "The answer was",
        working: "Working...",
        saveDrawing: "Save Drawing ♡",
        drawingSaved: "Drawing Saved ✓",
    },

    ru: {
        round: "Раунд",
        score: "Общий счёт",
        category: "Категория",
        start: "Начать игру",
        next: "Следующий раунд",
        secret: "Твоё задание",
        guessing: "Угадай рисунок!",
        loading: "Загружаем задание...",
        retry: "Попробовать снова",
        guessPlaceholder: "Твой ответ...",
        submit: "Ответить",
        latestGuess: "Последний ответ",
        accept: "Засчитать ответ",
        skip: "Пропустить раунд",
        correct: "Правильно!",
        skipped: "Раунд пропущен",
        answer: "Правильный ответ",
        working: "Подождите...",
        saveDrawing: "Сохранить рисунок ♡",
        drawingSaved: "Рисунок сохранён ✓",
    },
};

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : "Something went wrong.";
}

export default function DrawYourLoveRound({
    roomId,
    room,
    isArtist,
    language,
}: Props) {
    const t = text[language];

    const { round, phase } = room;

    const [category, setCategory] =
        useState<Category>(() =>
            categories.some(
                item => item.id === room.category
            )
                ? room.category as Category
                : "random"
        );

    const [prompt, setPrompt] =
        useState<Prompt | null>(null);

    const [promptError, setPromptError] =
        useState("");

    const [promptRetry, setPromptRetry] =
        useState(0);

    const [guess, setGuess] = useState("");

    const [busy, setBusy] = useState(false);

    const busyRef = useRef(false);

    const [pendingPhase, setPendingPhase] =
        useState<DrawRoundState["phase"] | null>(null);

    const [error, setError] = useState("");

    const [savedLocally, setSavedLocally] =
        useState(false);

    const drawingSaved =
        savedLocally ||
        room.savedDrawingRound === round;

    const transitionPending =
        pendingPhase === phase;

    const disabled = busy || transitionPending;

    // Retrieve the prompt privately.
    useEffect(() => {
        if (!isArtist || phase !== "drawing") {
            return;
        }

        let cancelled = false;

        setPrompt(null);
        setPromptError("");

        getPrompt({
            roomId,
            round,
        })
            .then(({ data }) => {
                if (!cancelled) {
                    setPrompt(data);
                }
            })
            .catch(err => {
                if (!cancelled) {
                    setPromptError(
                        errorMessage(err)
                    );
                }
            });

        return () => {
            cancelled = true;
        };
    }, [
        roomId,
        round,
        phase,
        isArtist,
        promptRetry,
    ]);

    async function runAction(
        action: () => Promise<boolean>
    ) {
        if (busyRef.current || transitionPending) {
            return;
        }

        busyRef.current = true;
        setBusy(true);
        setError("");

        try {
            const transitioning = await action();

            // Keep controls disabled while waiting
            // for the authoritative room snapshot.
            if (transitioning) {
                setPendingPhase(phase);
            }
        } catch (err) {
            console.error(
                "Draw Your Love action failed",
                {
                    roomId,
                    round,
                    error: err,
                }
            );

            setError(errorMessage(err));
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    }

    function handleStart() {
        void runAction(async () => {
            await startRound({
                roomId,
                expectedRound: round,
                category,
            });

            return true;
        });
    }

    function handleGuess() {
        const value = guess.trim();

        if (
            !value ||
            isArtist ||
            phase !== "drawing"
        ) {
            return;
        }

        void runAction(async () => {
            const result = await submitGuess({
                roomId,
                round,
                guessId: crypto.randomUUID(),
                guess: value,
            });

            setGuess("");

            return result.data.correct;
        });
    }

    function handleAccept() {
        if (!isArtist || !room.lastGuess) {
            return;
        }

        const guessId = room.lastGuess.id;

        void runAction(async () => {
            await resolveRound({
                roomId,
                round,
                action: "accept",
                guessId,
            });

            return true;
        });
    }

    function handleSkip() {
        if (!isArtist) return;

        void runAction(async () => {
            await resolveRound({
                roomId,
                round,
                action: "skip",
            });

            return true;
        });
    }

    function handleSave() {
        if (
            phase !== "reveal" ||
            drawingSaved
        ) {
            return;
        }

        void runAction(async () => {
            await saveDrawing({
                roomId,
                round,
            });

            setSavedLocally(true);

            // Saving does not change the game phase.
            return false;
        });
    }

    const boardId =
        phase === "lobby"
            ? "practice"
            : room.boardId;

    const canDraw =
        isArtist &&
        (
            phase === "lobby" ||
            (
                phase === "drawing" &&
                prompt !== null
            )
        );

    return (
        <div className="dyl-game">

            <div className="dyl-score">
                <span>
                    {t.round} {round}
                </span>

                <span>
                    {t.score}: {room.score}
                </span>
            </div>

            {phase === "drawing" && (
                <div className="dyl-prompt">
                    {isArtist ? (
                        <>
                            <span>{t.secret}</span>

                            <strong>
                                {prompt
                                    ? prompt[language]
                                    : promptError
                                        ? "—"
                                        : t.loading}
                            </strong>

                            {promptError && (
                                <>
                                    <p className="dyl-error">
                                        {promptError}
                                    </p>

                                    <button
                                        type="button"
                                        className="dyl-secondary"
                                        onClick={() =>
                                            setPromptRetry(
                                                previous =>
                                                    previous + 1
                                            )
                                        }
                                    >
                                        {t.retry}
                                    </button>
                                </>
                            )}
                        </>
                    ) : (
                        <strong>
                            {t.guessing}
                        </strong>
                    )}
                </div>
            )}

            {phase === "reveal" && (
                <div className="dyl-reveal">
                    <h2>
                        {room.revealReason === "skipped"
                            ? t.skipped
                            : t.correct}
                    </h2>

                    <span>{t.answer}</span>

                    <strong>
                        {room.revealedPrompt?.[language]}
                    </strong>

                    {(room.points ?? 0) > 0 && (
                        <p>+{room.points}</p>
                    )}
                </div>
            )}

            {boardId && (
                <DrawYourLoveSharedBoard
                    key={`${roomId}:${boardId}`}
                    roomId={roomId}
                    boardId={boardId}
                    canDraw={canDraw}
                    language={language}
                />
            )}

            {phase === "drawing" &&
                room.lastGuess && (
                    <div className="dyl-latest-guess">
                        <span>
                            {t.latestGuess}
                        </span>

                        <strong>
                            {room.lastGuess.text}
                        </strong>
                    </div>
                )}

            {phase === "drawing" && !isArtist && (
                <form
                    className="dyl-guess-form"
                    onSubmit={event => {
                        event.preventDefault();
                        handleGuess();
                    }}
                >
                    <input
                        type="text"
                        maxLength={160}
                        autoComplete="off"
                        value={guess}
                        placeholder={t.guessPlaceholder}
                        aria-label={t.guessPlaceholder}
                        onChange={event =>
                            setGuess(event.target.value)
                        }
                    />

                    <button
                        type="submit"
                        className="dyl-primary"
                        disabled={
                            disabled || !guess.trim()
                        }
                    >
                        {busy ? t.working : t.submit}
                    </button>
                </form>
            )}

            {phase === "drawing" && isArtist && (
                <div className="dyl-round-actions">
                    {room.lastGuess && (
                        <button
                            type="button"
                            className="dyl-primary"
                            disabled={disabled}
                            onClick={handleAccept}
                        >
                            ✓ {t.accept}
                        </button>
                    )}

                    <button
                        type="button"
                        className="dyl-secondary"
                        disabled={disabled}
                        onClick={handleSkip}
                    >
                        {t.skip}
                    </button>
                </div>
            )}

            {phase === "reveal" && (
                <div className="dyl-save-actions">
                    <button
                        type="button"
                        className={
                            drawingSaved
                                ? "dyl-save-button saved"
                                : "dyl-save-button"
                        }
                        disabled={disabled || drawingSaved}
                        onClick={handleSave}
                    >
                        {drawingSaved
                            ? t.drawingSaved
                            : t.saveDrawing}
                    </button>
                </div>
            )}

            {(phase === "lobby" ||
                phase === "reveal") && (
                    <div className="dyl-round-actions">

                        <div className="dyl-category">
                            <label
                                htmlFor="dyl-category"
                            >
                                {t.category}
                            </label>

                            <select
                                id="dyl-category"
                                value={category}
                                disabled={disabled}
                                onChange={event =>
                                    setCategory(event.target.value as Category)
                                }
                            >
                                {categories.map(item => (
                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >
                                        {item[language]}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <button
                            type="button"
                            className="dyl-primary"
                            disabled={disabled}
                            onClick={handleStart}
                        >
                            {disabled
                                ? t.working
                                : phase === "lobby"
                                    ? t.start
                                    : t.next}
                        </button>
                    </div>
                )}

            {error && (
                <p
                    className="dyl-error"
                    role="alert"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
