import { Routes, Route } from "react-router-dom";
import LoveQuestRetroGame from "./components/LoveQuestRetroGame";
import DigitalScrapbook from "./components/DigitalScrapbook";
import OrderAKev from "./components/OrderAKev";
import CutieCaptcha from "./components/CutieCaptcha";
import WouldYouRather from "./components/WouldYouRather";
import KevandraArcade from "./components/KevandraArcade";
import Wavelength from "./components/Wavelength";
import WavelengthOnline from "./components/WavelengthOnline";
import WouldYouRatherOnline from "./components/WouldYouRatherOnline";
import DrawYourLove from "./components/DrawYourLove";
import DrawYourLoveOnline from "./components/DrawYourLoveOnline";
import DrawYourLoveGallery from "./components/DrawYourLoveGallery";

export default function App() {
    return (
        <Routes>
            <Route path="/" element={<LoveQuestRetroGame />} />
            <Route path="/scrapbook" element={<DigitalScrapbook />} />
            <Route path="/scrapbook/:bookId/view" element={<DigitalScrapbook />} />
            <Route path="/order-a-kev" element={<OrderAKev />} />
            <Route path="/security-check" element={<CutieCaptcha />} />
            <Route path="/would-you-rather" element={<WouldYouRather />} />
            <Route path="/arcade" element={<KevandraArcade />} />
            <Route path="/wavelength" element={<Wavelength />} />
            <Route path="/wavelength/online" element={<WavelengthOnline />} />
            <Route path="/wavelength/room/:roomId" element={<WavelengthOnline />} />
            <Route
                path="/would-you-rather/online"
                element={<WouldYouRatherOnline />}
            />
            <Route
                path="/would-you-rather/room/:roomId"
                element={<WouldYouRatherOnline />}
            />
            <Route
                path="/draw-your-love"
                element={<DrawYourLove />}
            />

            <Route
                path="/draw-your-love/online"
                element={<DrawYourLoveOnline />}
            />

            <Route
                path="/draw-your-love/room/:roomId"
                element={<DrawYourLoveOnline />}
            />
            <Route
                path="/draw-your-love/gallery"
                element={<DrawYourLoveGallery />}
            />
        </Routes>
    );
}