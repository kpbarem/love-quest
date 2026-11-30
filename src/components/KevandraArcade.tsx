import { Link } from "react-router-dom";
import "./KevandraArcade.css";

export default function KevandraArcade() {
    return (
        <main className="arcade-page">
            <div className="arcade-shell">
                <header className="arcade-header">
                    <Link to="/" className="arcade-back">
                        ← LOVE QUEST
                    </Link>
                </header>

                <section className="arcade-intro">
                    <h1>KEVANDRA ARCADE</h1>
                </section>

                <section className="arcade-games">
                    <Link to="/would-you-rather" className="arcade-game">
                        <div className="arcade-game-art arcade-game-wyr">
                            <span className="arcade-choice-a">A</span>
                            <span className="arcade-or">OR</span>
                            <span className="arcade-choice-b">B</span>
                        </div>

                        <div className="arcade-game-details">
                            <span className="arcade-game-label">THE CLASSIC</span>
                            <h2>Would You Rather?</h2>
                            <span className="arcade-play">PLAY →</span>
                        </div>
                    </Link>

                    <Link to="/wavelength" className="arcade-game">
                        <div className="arcade-game-art arcade-game-wave">
                            <div className="arcade-spectrum">
                                <span className="arcade-spectrum-marker" />
                            </div>
                            <span className="arcade-wave-caption">
                                HOW CLOSE CAN YOU GET?
                            </span>
                        </div>

                        <div className="arcade-game-details">
                            <span className="arcade-game-label">THE MIND READER</span>
                            <h2>Wavelength</h2>
                            <span className="arcade-play">PLAY →</span>
                        </div>
                    </Link>

                    <Link to="/draw-your-love" className="arcade-game">
                        <div className="arcade-game-art arcade-game-draw">
                            <svg
                                viewBox="0 0 220 140"
                                className="arcade-draw-sketch"
                                aria-hidden="true"
                            >
                                <rect
                                    x="42"
                                    y="12"
                                    width="128"
                                    height="116"
                                    rx="3"
                                    fill="#fffdf8"
                                    stroke="#d2c7b6"
                                    transform="rotate(-7 106 70)"
                                />

                                <path
                                    d="M106 96 C28 45 78 20 106 54
                   C136 20 184 45 106 96Z"
                                    fill="none"
                                    stroke="#b3473c"
                                    strokeWidth="4"
                                    strokeLinecap="round"
                                />

                                <path
                                    d="M138 94 L191 22 L200 29
                   L147 101 L134 108Z"
                                    fill="#ceaf7a"
                                    stroke="#292823"
                                    strokeWidth="1.5"
                                />

                                <path
                                    d="M134 108 L138 94 L147 101Z"
                                    fill="#292823"
                                />
                            </svg>
                        </div>

                        <div className="arcade-game-details">
                            <span className="arcade-game-label">
                                THE ARTIST
                            </span>
                            <h2>Draw Your Love</h2>
                            <span className="arcade-play">PLAY →</span>
                        </div>
                    </Link>

                </section>



                <footer className="arcade-footer">
                    🎵Let's play a love game. Play a love game🎵
                </footer>
            </div>
        </main>
    );
}