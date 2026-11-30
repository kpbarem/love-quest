
import {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    orderBy,
    query,
    setDoc,
    writeBatch,
} from "firebase/firestore";

import { db } from "../lib/firebase";

import DrawYourLoveBoard, {
    type DrawingStroke,
} from "./DrawYourLoveBoard";

type Props = {
    roomId: string;
    boardId: string;
    canDraw: boolean;
    language: "en" | "ru";
};

const SYNC_INTERVAL_MS = 150;

const BOARD_COLOR = "#fffdf8";

const colors = [
    "#302637",
    "#df658c",
    "#9663c7",
    "#4388dc",
    "#389c78",
    "#e9b342",
    "#e35e4f",
    "#8b6049",
];

export default function DrawYourLoveSharedBoard({
    roomId,
    boardId,
    canDraw,
    language,
}: Props) {
    const [strokes, setStrokes] =
        useState<DrawingStroke[]>([]);

    const [color, setColor] = useState(colors[0]);

    const [brushWidth, setBrushWidth] = useState(5);

    const [erasing, setErasing] = useState(false);

    const [drawing, setDrawing] = useState(false);

    const [loading, setLoading] = useState(true);

    const [synced, setSynced] = useState(false);

    const [editing, setEditing] = useState(false);

    const [error, setError] = useState("");

    const editingRef = useRef(false);

    const lastSyncRef = useRef(0);

    const strokesRef = collection(
        db,
        "drawYourLoveRooms",
        roomId,
        "boards",
        boardId,
        "strokes"
    );

    useEffect(() => {
        setStrokes([]);
        setLoading(true);
        setSynced(false);
        setError("");

        const drawingQuery = query(
            collection(
                db,
                "drawYourLoveRooms",
                roomId,
                "boards",
                boardId,
                "strokes"
            ),
            orderBy("startedAt", "asc")
        );

        const unsubscribe = onSnapshot(
            drawingQuery,
            { includeMetadataChanges: true },
            snapshot => {
                setStrokes(
                    snapshot.docs.map(document => ({
                        ...document.data(),
                        id: document.id,
                    }) as DrawingStroke)
                );

                setSynced(
                    !snapshot.metadata.fromCache &&
                    !snapshot.metadata.hasPendingWrites
                );

                setLoading(false);
            },
            err => {
                console.error(
                    "Drawing subscription failed",
                    err
                );

                setError(
                    language === "ru"
                        ? "Не удалось загрузить рисунок."
                        : "Could not load the drawing."
                );

                setSynced(false);
                setLoading(false);
            }
        );

        return unsubscribe;
    }, [roomId, boardId, language]);

    function publishStroke(stroke: DrawingStroke) {
        if (!canDraw) return;

        void setDoc(
            doc(strokesRef, stroke.id),
            stroke
        ).catch(err => {
            console.error(
                "Stroke synchronization failed",
                err
            );

            setError(
                language === "ru"
                    ? "Не удалось сохранить рисунок."
                    : "Could not synchronize the drawing."
            );
        });
    }

    function handleStrokeProgress(
        stroke: DrawingStroke
    ) {
        if (!canDraw || editingRef.current) return;

        setDrawing(true);

        const now = performance.now();

        const isFirstPoint =
            stroke.points.length === 1;

        if (
            isFirstPoint ||
            now - lastSyncRef.current >= SYNC_INTERVAL_MS
        ) {
            lastSyncRef.current = now;

            publishStroke(stroke);
        }
    }

    function handleStrokeComplete(
        stroke: DrawingStroke
    ) {
        setDrawing(false);

        if (!canDraw) return;

        // Always publish the final stroke, even
        // if the throttle interval hasn't elapsed.
        publishStroke(stroke);
    }

    function handleStrokeCancel(strokeId: string) {
        setDrawing(false);

        if (!canDraw) return;

        void deleteDoc(
            doc(strokesRef, strokeId)
        ).catch(err => {
            console.error(
                "Could not cancel stroke",
                err
            );

            setError(
                language === "ru"
                    ? "Не удалось отменить линию."
                    : "Could not cancel the stroke."
            );
        });
    }

    async function undo() {
        if (
            !canDraw ||
            !synced ||
            drawing ||
            editingRef.current ||
            strokes.length === 0
        ) {
            return;
        }

        editingRef.current = true;
        setEditing(true);

        try {
            const lastStroke =
                strokes[strokes.length - 1];

            await deleteDoc(
                doc(strokesRef, lastStroke.id)
            );
        } catch (err) {
            console.error("Undo failed", err);

            setError(
                language === "ru"
                    ? "Не удалось отменить действие."
                    : "Could not undo the stroke."
            );
        } finally {
            editingRef.current = false;
            setEditing(false);
        }
    }

    async function clear() {
        if (
            !canDraw ||
            !synced ||
            drawing ||
            editingRef.current ||
            strokes.length === 0
        ) {
            return;
        }

        editingRef.current = true;
        setEditing(true);

        try {
            // Stay below Firestore's batch limit.
            for (
                let index = 0;
                index < strokes.length;
                index += 400
            ) {
                const batch = writeBatch(db);

                for (
                    const stroke of strokes.slice(
                        index,
                        index + 400
                    )
                ) {
                    batch.delete(
                        doc(strokesRef, stroke.id)
                    );
                }

                await batch.commit();
            }
        } catch (err) {
            console.error("Clear failed", err);

            setError(
                language === "ru"
                    ? "Не удалось очистить рисунок."
                    : "Could not clear the drawing."
            );
        } finally {
            editingRef.current = false;
            setEditing(false);
        }
    }

    const canEdit =
        canDraw && !loading && !editing;

    const toolsDisabled =
        !canEdit ||
        drawing ||
        !synced ||
        strokes.length === 0;

    return (
        <div className="dyl-shared-board">
            {loading && (
                <p className="dyl-lobby-message">
                    {language === "ru"
                        ? "Загружаем рисунок..."
                        : "Loading drawing..."}
                </p>
            )}

            <div className="dyl-board">
                <DrawYourLoveBoard
                    key={`${roomId}:${boardId}:${canDraw}`}
                    strokes={strokes}
                    color={erasing ? BOARD_COLOR : color}
                    brushWidth={
                        erasing
                            ? Math.max(brushWidth, 15)
                            : brushWidth
                    }
                    enabled={canEdit}
                    onStrokeProgress={
                        handleStrokeProgress
                    }
                    onStrokeComplete={
                        handleStrokeComplete
                    }
                    onStrokeCancel={
                        handleStrokeCancel
                    }
                />
            </div>

            {canDraw && (
                <>
                    <div className="dyl-palette">
                        {colors.map(item => (
                            <button
                                key={item}
                                type="button"
                                className={
                                    !erasing && color === item
                                        ? "dyl-color selected"
                                        : "dyl-color"
                                }
                                style={{
                                    backgroundColor: item,
                                }}
                                aria-label={item}
                                aria-pressed={
                                    !erasing && color === item
                                }
                                onClick={() => {
                                    setColor(item);
                                    setErasing(false);
                                }}
                            />
                        ))}
                    </div>

                    <div className="dyl-brush">
                        <label htmlFor="dyl-online-brush">
                            {language === "ru"
                                ? "Размер кисти"
                                : "Brush size"}
                        </label>

                        <input
                            id="dyl-online-brush"
                            type="range"
                            min={2}
                            max={25}
                            value={brushWidth}
                            onChange={event =>
                                setBrushWidth(
                                    Number(event.target.value)
                                )
                            }
                        />

                        <div className="dyl-brush-preview">
                            <span
                                style={{
                                    width: brushWidth,
                                    height: brushWidth,
                                    backgroundColor: color,
                                }}
                            />
                        </div>
                    </div>

                    <div className="dyl-tools">
                        <button
                            type="button"
                            className={
                                erasing ? "active" : ""
                            }
                            onClick={() =>
                                setErasing(previous => !previous)
                            }
                        >
                            🧽 {language === "ru"
                                ? "Ластик"
                                : "Eraser"}
                        </button>

                        <button
                            type="button"
                            disabled={toolsDisabled}
                            onClick={undo}
                        >
                            ↶ {language === "ru"
                                ? "Отменить"
                                : "Undo"}
                        </button>

                        <button
                            type="button"
                            disabled={toolsDisabled}
                            onClick={clear}
                        >
                            ✕ {language === "ru"
                                ? "Очистить"
                                : "Clear"}
                        </button>
                    </div>
                </>
            )}

            <p className="dyl-sync-status">
                {synced
                    ? language === "ru"
                        ? "● Синхронизировано"
                        : "● Synchronized"
                    : language === "ru"
                        ? "Синхронизация..."
                        : "Synchronizing..."}
            </p>

            {error && (
                <p className="dyl-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
