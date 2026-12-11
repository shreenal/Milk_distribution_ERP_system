import { usePaperContext } from "../context/PaperContext";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";

export default function SheetSelector() {
  const { selectedPaper, selectedSheetId, selectSheet, isLoading } =
    usePaperContext();

  if (!selectedPaper) {
    return null;
  }

  const sheets = selectedPaper.order_sheet;

  if (sheets.length === 0) {
    return null;
  }

  const selectedSheet =
    sheets.find((sheet) => sheet.id === selectedSheetId) ?? sheets[0];

  return (
    <Tabs
      value={String(selectedSheet.id)}
      onValueChange={(value) => selectSheet(Number(value))}
    >
      <TabsList variant="line" className="max-w-full overflow-x-auto">
        {sheets.map((sheet) => (
          <TabsTrigger
            key={sheet.id}
            value={String(sheet.id)}
            disabled={isLoading}
          >
            {sheet.master_group.name}

            {/* {sheet.no_operation && (
                            <span className="text-xs font-normal text-muted-foreground">
                                No operation
                            </span>
                        )} */}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
