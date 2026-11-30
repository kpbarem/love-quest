import {
    useRef,
    useState,
    type PointerEvent,
} from "react";

export type DrawingPoint = {
    x: number;
    y: number;
};

export type DrawingStroke = {
    id: string;
    color: string;
    width: number;
    points: DrawingPoint[];
    startedAt: number;
};

type Props = {
    strokes: DrawingStroke[];
    color: string;
    brushWidth: number;
    enabled: boolean;
    onStrokeComplete: (stroke: DrawingStroke) => void;
    onStrokeProgress?: (stroke: DrawingStroke) => void;
    onStrokeCancel?: (strokeId: string) => void;
};

const BOARD_WIDTH = 800;
const BOARD_HEIGHT = 500;

export default function DrawYourLoveBoard({
    strokes,
    color,
    brushWidth,
    enabled,
    onStrokeComplete,
    onStrokeProgress,
    onStrokeCancel,
}: Props) {
    const svgRef = useRef<SVGSVGElement>(null);

    const activeStrokeRef =
        useRef<DrawingStroke | null>(null);

    const pointerIdRef = useRef<number | null>(null);

    const [activeStroke, setActiveStroke] =
        useState<DrawingStroke | null>(null);

    function getPoint(
        event: PointerEvent<SVGSVGElement>
    ): DrawingPoint {
        const rect =
            svgRef.current!.getBoundingClientRect();

        return {
            x: Math.max(
                0,
                Math.min(
                    BOARD_WIDTH,
                    ((event.clientX - rect.left) /
                        rect.width) * BOARD_WIDTH
                )
            ),
            y: Math.max(
                0,
                Math.min(
                    BOARD_HEIGHT,
                    ((event.clientY - rect.top) /
                        rect.height) * BOARD_HEIGHT
                )
            ),
        };
    }

    function handlePointerDown(
        event: PointerEvent<SVGSVGElement>
    ) {
        if (
            !enabled ||
            pointerIdRef.current !== null ||
            event.button !== 0
        ) {
            return;
        }

        event.preventDefault();

        const stroke: DrawingStroke = {
            id: crypto.randomUUID(),
            color,
            width: brushWidth,
            points: [getPoint(event)],
            startedAt: Date.now(),
        };

        pointerIdRef.current = event.pointerId;
        activeStrokeRef.current = stroke;

        event.currentTarget.setPointerCapture(
            event.pointerId
        );

        setActiveStroke(stroke);
        onStrokeProgress?.(stroke);
    }

    function handlePointerMove(
        event: PointerEvent<SVGSVGElement>
    ) {
        const stroke = activeStrokeRef.current;

        if (
            !enabled ||
            !stroke ||
            pointerIdRef.current !== event.pointerId
        ) {
            return;
        }

        const point = getPoint(event);

        const lastPoint =
            stroke.points[stroke.points.length - 1];

        // Ignore extremely small pointer movements.
        if (
            lastPoint &&
            Math.hypot(
                point.x - lastPoint.x,
                point.y - lastPoint.y
            ) < 1.5
        ) {
            return;
        }

        // Keep unusually long strokes from growing indefinitely.
        const previousPoints =
            stroke.points.length >= 1000
                ? stroke.points.filter(
                    (_, index) => index % 2 === 0
                )
                : stroke.points;

        const updatedStroke = {
            ...stroke,
            points: [...previousPoints, point],
        };

        activeStrokeRef.current = updatedStroke;
        setActiveStroke(updatedStroke);

        onStrokeProgress?.(updatedStroke);
    }

    function handlePointerUp(
        event: PointerEvent<SVGSVGElement>
    ) {
        const stroke = activeStrokeRef.current;

        if (
            !stroke ||
            pointerIdRef.current !== event.pointerId
        ) {
            return;
        }

        pointerIdRef.current = null;
        activeStrokeRef.current = null;
        setActiveStroke(null);

        if (
            event.currentTarget.hasPointerCapture(
                event.pointerId
            )
        ) {
            event.currentTarget.releasePointerCapture(
                event.pointerId
            );
        }

        if (enabled) {
            onStrokeComplete(stroke);
        }
    }

    function handlePointerCancel(
        event: PointerEvent<SVGSVGElement>
    ) {
        if (
            pointerIdRef.current !== event.pointerId
        ) {
            return;
        }

        const stroke = activeStrokeRef.current;

        pointerIdRef.current = null;
        activeStrokeRef.current = null;
        setActiveStroke(null);

        if (stroke) {
            onStrokeCancel?.(stroke.id);
        }
    }

    function renderStroke(stroke: DrawingStroke) {
        if (stroke.points.length === 0) {
            return null;
        }

        if (stroke.points.length === 1) {
            const point = stroke.points[0];

            return (
                <circle
                    key={stroke.id}
                    cx={point.x}
                    cy={point.y}
                    r={stroke.width / 2}
                    fill={stroke.color}
                />
            );
        }

        const points = stroke.points
            .map(point => `${point.x},${point.y}`)
            .join(" ");

        return (
            <polyline
                key={stroke.id}
                points={points}
                fill="none"
                stroke={stroke.color}
                strokeWidth={stroke.width}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        );
    }

    return (
        <svg
            ref={svgRef}
            viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
            preserveAspectRatio="none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={handlePointerCancel}
            aria-label="Drawing board"
            style={{
                display: "block",
                width: "100%",
                aspectRatio: "8 / 5",
                background: "#fffdf8",
                borderRadius: "16px",
                touchAction: enabled ? "none" : "auto",
                userSelect: "none",
                cursor: enabled
                    ? "crosshair"
                    : "default",
            }}
        >
            {strokes
                .filter(stroke => stroke.id !== activeStroke?.id)
                .map(renderStroke)}

            {activeStroke &&
                renderStroke(activeStroke)}
        </svg>
    );
}
