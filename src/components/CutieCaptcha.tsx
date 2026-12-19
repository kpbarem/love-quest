import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./CutieCaptcha.css";
import { Headphones, Image } from "lucide-react";

type Tile = {
  id: number;
  image: string;
  alt: string;
};

const kevImages: Tile[] = [
  { id: 1, image: "/kev-captcha/kev-1.jpg", alt: "Kev photo 1" },
  { id: 2, image: "/kev-captcha/kev-2.jpg", alt: "Kev photo 2" },
  { id: 3, image: "/kev-captcha/kev-3.jpg", alt: "Kev photo 3" },
  { id: 4, image: "/kev-captcha/kev-4.jpg", alt: "Kev photo 4" },
  { id: 5, image: "/kev-captcha/kev-5.jpg", alt: "Kev photo 5" },
  { id: 6, image: "/kev-captcha/kev-6.jpg", alt: "Kev photo 6" },
  { id: 7, image: "/kev-captcha/kev-7.jpg", alt: "Kev photo 7" },
  { id: 8, image: "/kev-captcha/kev-8.jpg", alt: "Kev photo 8" },
  { id: 9, image: "/kev-captcha/kev-9.jpg", alt: "Kev photo 9" },
];

const audioAnswers = [
  { id: "tea", label: "Bring you tea" },
  { id: "kiss", label: "Kiss you" },
  { id: "day", label: "Wish you an amazing day" },
  { id: "all", label: "All of the above" },
];

export default function CutieCaptcha() {
  const [selected, setSelected] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [audioMode, setAudioMode] = useState(false);
  const [audioAnswer, setAudioAnswer] = useState("");

  const allSelected = useMemo(
    () => selected.length === kevImages.length,
    [selected.length]
  );

  const verificationSuccessful = audioMode
    ? audioAnswer === "all"
    : allSelected;

  const toggleTile = (id: number) => {
    if (submitted) return;

    setSelected((current) =>
      current.includes(id)
        ? current.filter((tileId) => tileId !== id)
        : [...current, id]
    );
  };

  const handleVerify = () => {
    setSubmitted(true);
  };

  const reset = () => {
    setSelected([]);
    setAudioAnswer("");
    setSubmitted(false);
  };

  return (
    <div className="captcha-page">
      <div className="captcha-shell">
        <header className="captcha-header">
          <div>
            <div className="captcha-eyebrow">LOVE QUEST SECURITY SYSTEM</div>
            <h1>SECURITY CHECK</h1>
          </div>

          <Link to="/" className="captcha-home-link">
            ← LOVE QUEST
          </Link>
        </header>

        <div className="captcha-card">
          {audioMode && !submitted ? (
            <>
              <div className="captcha-title-row">
                <div>
                  <h2>Audio verification</h2>
                  <p>
                    Listen carefully to the recording and answer the
                    question below.
                  </p>
                </div>

                <div className="captcha-badge">CAPTCHA</div>
              </div>

              <div className="captcha-audio-content">
                <audio
                  className="captcha-audio-player"
                  controls
                  preload="none"
                  src="/kev-captcha/audio-verification.m4a"
                />

                <h3>What does the man in Arizona want to do?</h3>
                <div className="captcha-audio-answers">
                  {audioAnswers.map((answer) => (
                    <label
                      key={answer.id}
                      className={`captcha-audio-answer ${audioAnswer === answer.id ? "selected" : ""
                        }`}
                    >
                      <input
                        type="radio"
                        name="audio-answer"
                        value={answer.id}
                        checked={audioAnswer === answer.id}
                        onChange={() => setAudioAnswer(answer.id)}
                      />

                      <span>{answer.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="captcha-footer">
                <button
                  type="button"
                  className="captcha-icon-button"
                  aria-label="Image verification"
                  title="Image verification"
                  onClick={() => setAudioMode(false)}
                >
                  <Image size={22} />
                </button>

                <button
                  type="button"
                  className="captcha-verify-button"
                  disabled={!audioAnswer}
                  onClick={handleVerify}
                >
                  VERIFY
                </button>
              </div>
            </>
          ) : !submitted ? (
            <>
              <div className="captcha-title-row">
                <div>
                  <h2>Select all images containing cuties who deserve a kiss</h2>
                  <p>
                    If there are none, that would be surprising and honestly
                    upsetting.
                  </p>
                </div>

                <div className="captcha-badge">CAPTCHA</div>
              </div>

              <div className="captcha-grid">
                {kevImages.map((tile) => {
                  const isSelected = selected.includes(tile.id);

                  return (
                    <button
                      key={tile.id}
                      type="button"
                      className={`captcha-tile ${isSelected ? "selected" : ""}`}
                      onClick={() => toggleTile(tile.id)}
                    >
                      <img src={tile.image} alt={tile.alt} />
                      <span className="captcha-check">
                        {isSelected ? "✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="captcha-footer">
                <div className="captcha-footer-left">
                  <button
                    type="button"
                    className="captcha-icon-button"
                    aria-label="Audio verification"
                    title="Audio verification"
                    onClick={() => setAudioMode(true)}
                  >
                    <Headphones size={22} />
                  </button>

                  <div className="captcha-status">
                    Selected: {selected.length} / {kevImages.length}
                  </div>
                </div>

                <button
                  type="button"
                  className="captcha-verify-button"
                  onClick={handleVerify}
                >
                  VERIFY
                </button>
              </div>
            </>
          ) : (
            <div className="captcha-result">
              {verificationSuccessful ? (
                <>
                  <div className="captcha-result-label success">
                    VERIFICATION SUCCESSFUL
                  </div>

                  <h2>
                    {audioMode ? "Excellent listening skills." : "Excellent work."}
                  </h2>

                  <p>
                    {audioMode
                      ? "You correctly identified all three intentions of the man in Arizona."
                      : "You correctly identified every known cutie in the security grid."}
                  </p>

                  <p className="captcha-love-note">
                    {audioMode
                      ? "I hope you have an amazing day, my love. ❤️"
                      : "Access granted to the most beautiful girl in the world. ❤️"}
                  </p>
                </>
              ) : (
                <>
                  <div className="captcha-result-label error">
                    VERIFICATION INCOMPLETE
                  </div>

                  <h2>Hmm. Interesting.</h2>

                  <p>
                    {audioMode
                      ? "Our system believes you may have underestimated the man's intentions."
                      : "Our system believes you may have missed one or more cuties."}
                  </p>

                  <p className="captcha-love-note">
                    Please try again.
                  </p>
                </>
              )}

              <div className="captcha-result-actions">
                {!verificationSuccessful && (
                  <button
                    type="button"
                    className="captcha-secondary-button"
                    onClick={reset}
                  >
                    TRY AGAIN
                  </button>
                )}

                <button
                  type="button"
                  className="captcha-primary-button"
                  onClick={() => {
                    window.location.href = "/order-a-kev";
                  }}
                >
                  CONTINUE
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}