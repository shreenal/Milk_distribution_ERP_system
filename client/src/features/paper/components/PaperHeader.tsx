import { Badge } from "@/shared/components/ui/badge";

import { usePaperContext } from "../context/PaperContext";
import { formatSaleDate } from "../utils/format";

// The identity of the paper on screen: its sale date is the page title, with
// "Today" / "Tomorrow" when it is one of the two live papers. "Daily paper"
// stays in the accessible name; the sidebar and back button carry it visually.
export default function PaperHeader() {
  const { selectedSaleDate, current } = usePaperContext();

  const relative =
    selectedSaleDate === null || current === null
      ? null
      : selectedSaleDate === current.dates.delivery
        ? "Today"
        : selectedSaleDate === current.dates.ordering
          ? "Tomorrow"
          : null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">
        <span className="sr-only">Daily paper: </span>
        {selectedSaleDate
          ? formatSaleDate(selectedSaleDate)
          : current === null
            ? "Loading..."
            : "No date selected"}
      </h1>

      {relative && <Badge variant="outline">{relative}</Badge>}
    </div>
  );
}
