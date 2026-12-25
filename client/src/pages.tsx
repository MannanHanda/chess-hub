import { Bones } from "./components/Bits.tsx";
import { later } from "./later.tsx";

const waiting = <main className="page"><Bones heights={[40, 120, 320]} /></main>;

// Loaded only when first opened, so the first page doesn't wait for the board and chart code.
export const GamePage = later(() => import("./pages/GamePage.tsx"), waiting);
export const StyleCardPage = later(() => import("./pages/StyleCardPage.tsx"), waiting);
export const StatsPage = later(() => import("./pages/StatsPage.tsx"), waiting);
export const OpeningsPage = later(() => import("./pages/OpeningsPage.tsx"), waiting);
export const PuzzlesPage = later(() => import("./pages/PuzzlesPage.tsx"), waiting);
export const TourPage = later(() => import("./pages/TourPage.tsx"), <main className="story" data-tone="violet" />);
export const YearPage = later(() => import("./pages/YearPage.tsx"), waiting);
export const AskPage = later(() => import("./pages/AskPage.tsx"), waiting);
export const DashboardPage = later(() => import("./pages/DashboardPage.tsx"), waiting);
export const PlacesPage = later(() => import("./pages/PlacesPage.tsx"), waiting);
export const PlacePage = later(() => import("./pages/PlacePage.tsx"), waiting);
export const ManagePlacesPage = later(() => import("./pages/ManagePlacesPage.tsx"), waiting);
export const AccountPage = later(() => import("./pages/AccountPage.tsx"), waiting);
export const PrivacyPage = later(() => import("./pages/PrivacyPage.tsx"), waiting);
export const OwnerPage = later(() => import("./pages/OwnerPage.tsx"), waiting);
export const DevPiecesPage = later(() => import("./pages/DevPiecesPage.tsx"), waiting);
