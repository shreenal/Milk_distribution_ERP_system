import { Check } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/shared/components/ui/item";

import { usePaperContext } from "../context/PaperContext";
import { formatSaleDate } from "../utils/format";

// PA-4: the server decides the ordering date; it is only shown here.
// Always rendered (inside PaperManagement) so the section keeps its shape:
// once the paper exists the button gives way to a plain statement.
export default function GeneratePaperCard({
  orderingDate,
  exists,
}: {
  orderingDate: string;
  exists: boolean;
}) {
  const { isLoading, createPaper } = usePaperContext();

  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>Tomorrow’s paper · {formatSaleDate(orderingDate)}</ItemTitle>

        <ItemDescription className="line-clamp-none">
          Papers can only be generated for the current business day.
        </ItemDescription>
      </ItemContent>

      <ItemActions>
        {exists ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Check className="size-4" aria-hidden="true" />
            Already generated
          </p>
        ) : (
          <Button
            variant="outline"
            disabled={isLoading}
            onClick={() => {
              void createPaper();
            }}
          >
            Generate paper
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}
