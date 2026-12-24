import type { RatingPoint, RatingProgress } from "@chess-hub/shared";
import { formatRating, signed, sourceNames, timeClassNames } from "../format.ts";
import { Count } from "./Count.tsx";

export const ratingKey = (rating: RatingProgress) => `${rating.accountId}/${rating.timeClass}`;

/** The shape of a rating over time, with no axes. The numbers beside it carry the detail. */
function Spark({ points }: { points: RatingPoint[] }) {
  if (points.length < 2) return <span className="spark" />;
  const ratings = points.map((point) => point.rating);
  const low = Math.min(...ratings);
  const range = Math.max(...ratings) - low || 1;
  const from = points[0]!.at;
  const span = points.at(-1)!.at - from || 1;
  const line = points.map(({ at, rating }) => `${(((at - from) / span) * 100).toFixed(2)},${(30 - ((rating - low) / range) * 28).toFixed(2)}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={line} fill="none" stroke="var(--chart-main)" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** One rating on one site. Ratings from two sites never share a tile. */
export function RatingTile({ rating }: { rating: RatingProgress }) {
  return (
    <>
      <span className="tile-top"><strong>{timeClassNames[rating.timeClass]}</strong><span className="site">{sourceNames[rating.source]}</span></span>
      <span className="tile-value">
        <Count to={rating.last.rating} from={rating.last.rating - rating.change} name={`rating-${ratingKey(rating)}`} write={formatRating} />
        <span className={rating.change > 0 ? "up" : rating.change < 0 ? "down" : "quiet"}>{signed(rating.change)}</span>
      </span>
      <Spark points={rating.points} />
    </>
  );
}
