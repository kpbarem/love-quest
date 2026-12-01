
import {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    Link,
    useNavigate,
    useParams,
} from "react-router-dom";

import {
    doc,
    onSnapshot,
} from "firebase/firestore";

import { httpsCallable } from "firebase/functions";

import {
    db,
    functions,
    ensureAnonymousAuth,
} from "../lib/firebase";
import DrawYourLoveRound, {
    type DrawRoundState,
} from "./DrawYourLoveRound";


import "./DrawYourLove.css";

type Language = "en" | "ru";

type Room = DrawRoundState & {
    players: string[];
    hostUid: string;
    guestUid: string | null;
    status: "waiting" | "ready";
    phase: "lobby" | "drawing" | "reveal";
    round: number;
    artistUid: string;
    category: string;
    score: number;
};

type RoomResponse = {
    roomId: string;
    playerNumber: number;
};

const createRoom = httpsCallable<
    undefined,
    RoomResponse
>(functions, "createDrawYourLoveRoom");

const joinRoom = httpsCallable<
    { roomId: string },
    RoomResponse
>(functions, "joinDrawYourLoveRoom");

const text = {
    en: {
        title: "Draw Your Love",
        dedication:
            "Inspired by our first night together in Moscow. ♡",

        back: "← KEVANDRA ARCADE",
        create: "Create Online Room",
        creating: "Creating room...",
        practice: "Drawing Practice",
        connecting: "Connecting...",
        waiting: "Waiting for the other player",
        copy: "Copy Invitation Link",
        copied: "Link Copied!",
        player1: "Player 1",
        player2: "Player 2",
        joined: "Joined",
        notJoined: "Waiting to join",
        ready: "Both players are ready!",
        youDraw: "You'll draw first.",
        youGuess: "You'll guess first.",
    },

    ru: {
        title: "Нарисуй свою любовь",
        dedication:
            "Вдохновлено нашим первым вечером вместе в Москве. ♡",

        back: "← KEVANDRA ARCADE",
        create: "Создать онлайн-комнату",
        creating: "Создаём комнату...",
        practice: "Рисуем",
        connecting: "Подключаемся...",
        waiting: "Ждём второго игрока",
        copy: "Скопировать ссылку",
        copied: "Ссылка скопирована!",
        player1: "Игрок 1",
        player2: "Игрок 2",
        joined: "В игре",
        notJoined: "Ожидание",
        ready: "Оба игрока готовы!",
        youDraw: "Ты рисуешь первой.",
        youGuess: "Ты угадываешь первой.",
    },
};

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : "Something went wrong.";
}

export default function DrawYourLoveOnline() {
    const { roomId } =
        useParams<{ roomId: string }>();

    const navigate = useNavigate();

    const [room, setRoom] =
        useState<Room | null>(null);

    const [uid, setUid] =
        useState<string | null>(null);

    const [language, setLanguage] =
        useState<Language>(() =>
            localStorage.getItem(
                "kevandra-draw-language"
            ) === "ru"
                ? "ru"
                : "en"
        );

    const [loading, setLoading] =
        useState(Boolean(roomId));

    const [creating, setCreating] = useState(false);
    const creatingRef = useRef(false);

    const [copied, setCopied] = useState(false);

    const [error, setError] = useState("");

    const t = text[language];

    function changeLanguage(next: Language) {
        setLanguage(next);

        localStorage.setItem(
            "kevandra-draw-language",
            next
        );
    }

    useEffect(() => {
        setRoom(null);
        setUid(null);
        setError("");
        setCopied(false);
        setLoading(Boolean(roomId));

        if (!roomId) return;

        const currentRoomId = roomId;

        let cancelled = false;
        let unsubscribe: (() => void) | undefined;

        async function connect() {
            try {
                const user = await ensureAnonymousAuth();

                if (cancelled) return;

                await joinRoom({
                    roomId: currentRoomId,
                });

                if (cancelled) return;

                setUid(user.uid);

                unsubscribe = onSnapshot(
                    doc(
                        db,
                        "drawYourLoveRooms",
                        currentRoomId
                    ),

                    snapshot => {
                        if (cancelled) return;

                        if (!snapshot.exists()) {
                            setRoom(null);
                            setError("Room not found.");
                            setLoading(false);
                            return;
                        }

                        setRoom(snapshot.data() as Room);
                        setLoading(false);
                    },

                    err => {
                        if (cancelled) return;

                        console.error(err);

                        setRoom(null);
                        setError(errorMessage(err));
                        setLoading(false);
                    }
                );
            } catch (err) {
                if (cancelled) return;

                console.error(err);

                setError(errorMessage(err));
                setLoading(false);
            }
        }

        void connect();

        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, [roomId]);

    async function handleCreate() {
        if (creatingRef.current) return;

        creatingRef.current = true;

        setCreating(true);
        setError("");

        try {
            await ensureAnonymousAuth();

            const result = await createRoom();

            navigate(
                `/draw-your-love/room/${result.data.roomId}`
            );
        } catch (err) {
            console.error(err);
            setError(errorMessage(err));
        } finally {
            creatingRef.current = false;
            setCreating(false);
        }
    }

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(
                window.location.href
            );

            setCopied(true);
        } catch {
            setError("Could not copy invitation link.");
        }
    }

    const isArtist =
        uid !== null &&
        room?.artistUid === uid;

    return (
        <main className="dyl-page">
            <div className="dyl-shell">
                <header className="dyl-header">
                    <Link to="/arcade">
                        {t.back}
                    </Link>

                    <div className="dyl-languages">
                        <button
                            type="button"
                            className={
                                language === "en"
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                changeLanguage("en")
                            }
                        >
                            EN
                        </button>

                        <button
                            type="button"
                            className={
                                language === "ru"
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                changeLanguage("ru")
                            }
                        >
                            RU
                        </button>
                    </div>
                </header>

                <section className="dyl-card">
                    <div className="dyl-icon">🎨</div>

                    <h1>{t.title}</h1>

                    <p className="dyl-dedication">
                        {t.dedication}
                    </p>

                    {!roomId && (
                        <div className="dyl-lobby-actions">
                            <button
                                type="button"
                                className="dyl-primary"
                                disabled={creating}
                                onClick={handleCreate}
                            >
                                {creating
                                    ? t.creating
                                    : t.create}
                            </button>

                            <Link
                                className="dyl-secondary"
                                to="/draw-your-love"
                            >
                                {t.practice}
                            </Link>
                        </div>
                    )}

                    {roomId && loading && (
                        <p className="dyl-lobby-message">
                            {t.connecting}
                        </p>
                    )}

                    {roomId && !loading && room && (
                        <div className="dyl-lobby">
                            <div className="dyl-players">
                                <div className="dyl-player">
                                    <strong>
                                        {t.player1}
                                    </strong>

                                    <span className="dyl-joined">
                                        ● {t.joined}
                                    </span>
                                </div>

                                <div className="dyl-player">
                                    <strong>
                                        {t.player2}
                                    </strong>

                                    <span
                                        className={
                                            room.guestUid
                                                ? "dyl-joined"
                                                : "dyl-not-joined"
                                        }
                                    >
                                        {room.guestUid
                                            ? `● ${t.joined}`
                                            : t.notJoined}
                                    </span>
                                </div>
                            </div>

                            {room.status === "waiting" && (
                                <>
                                    <p className="dyl-lobby-message">
                                        {t.waiting}
                                    </p>

                                    <button
                                        type="button"
                                        className="dyl-primary"
                                        onClick={handleCopy}
                                    >
                                        {copied
                                            ? t.copied
                                            : t.copy}
                                    </button>
                                </>
                            )}

                            {room.status === "ready" &&
                                room.phase === "lobby" && (
                                    <div className="dyl-ready">
                                        <strong>
                                            {t.ready}
                                        </strong>

                                        <p>
                                            {isArtist
                                                ? t.youDraw
                                                : t.youGuess}
                                        </p>
                                    </div>
                                )}
                        </div>
                    )}
                    {roomId &&
                        !loading &&
                        room?.status === "ready" && (
                            <DrawYourLoveRound
                                key={`${roomId}:${room.round}`}
                                roomId={roomId}
                                room={room}
                                isArtist={isArtist}
                                language={language}
                            />
                        )}

                    {error && (
                        <p
                            className="dyl-error"
                            role="alert"
                        >
                            {error}
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}
