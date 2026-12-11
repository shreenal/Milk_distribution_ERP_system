import { useCallback, useEffect, useRef, useState } from "react";

import { useActiveBanks } from "@/features/masters/banks/queries/useBanks";
import { useActiveEmployees } from "@/features/masters/employees/queries/useEmployees";
import { useActiveExpenseTypes } from "@/features/masters/expense-type/queries/useExpenseTypes";
import { usePaperContext } from "@/features/paper/context";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { toast } from "@/shared/components/ui/toast";

import {
  BankDepositsSection,
  CashSettlementSubmission,
  CashSettlementSummary,
  CashSettlementToolbar,
  DirectCollectionsSection,
  RouteDenominationsSection,
  RouteExpensesSection,
  RouteSettlementOverview,
} from "../components";
import { useCashSettlement } from "../queries/useCashSettlement";
import { useSaveCashSettlement } from "../mutations/useSaveCashSettlement";
import {
  EMPTY_DENOMINATIONS,
  type BankDepositDraft,
  type CashSettlementView,
  type DenominationField,
  type DirectCollectionDraft,
  type RouteDenominationDraft,
  type RouteExpenseDraft,
} from "../types/cash-settlement.types";

function newKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeExpenseDrafts(
  rows: NonNullable<
    ReturnType<typeof useCashSettlement>["data"]
  >["routeExpenses"],
): RouteExpenseDraft[] {
  return rows.map((row) => ({
    draftKey: `expense-${row.id}`,
    id: row.id,
    sheetId: row.sheetId,
    routeName: row.routeName,
    expenseTypeId: row.expenseTypeId,
    expenseTypeName: row.expenseTypeName,
    amount: row.amount,
  }));
}

function makeDenominationDrafts(
  data: Pick<CashSettlementView, "routeDenominations" | "routeSettlements">,
): RouteDenominationDraft[] {
  const bySheet = new Map(
    data.routeDenominations.map((row) => [row.sheetId, row]),
  );

  return data.routeSettlements.map((route) => {
    const stored = bySheet.get(route.sheetId);

    return {
      sheetId: route.sheetId,
      routeName: route.routeName,
      note2000: stored?.note2000 ?? 0,
      note500: stored?.note500 ?? 0,
      note200: stored?.note200 ?? 0,
      note100: stored?.note100 ?? 0,
      note50: stored?.note50 ?? 0,
      note20: stored?.note20 ?? 0,
      note10: stored?.note10 ?? 0,
      coins: stored?.coins ?? 0,
    };
  });
}

function makeDirectDrafts(
  rows: NonNullable<
    ReturnType<typeof useCashSettlement>["data"]
  >["directCollections"],
): DirectCollectionDraft[] {
  return rows.map((row) => ({
    draftKey: `direct-${row.id}`,
    id: row.id,
    employeeId: row.employeeId,
    employeeName: row.employeeName,
    note2000: row.note2000,
    note500: row.note500,
    note200: row.note200,
    note100: row.note100,
    note50: row.note50,
    note20: row.note20,
    note10: row.note10,
    coins: row.coins,
  }));
}

function makeDepositDrafts(
  rows: NonNullable<
    ReturnType<typeof useCashSettlement>["data"]
  >["bankDeposits"],
): BankDepositDraft[] {
  return rows.map((row) => ({
    draftKey: `deposit-${row.id}`,
    id: row.id,
    bankId: row.bankId,
    bankName: row.bankName,
    note2000: row.note2000,
    note500: row.note500,
    note200: row.note200,
    note100: row.note100,
    note50: row.note50,
    note20: row.note20,
    note10: row.note10,
    coins: row.coins,
  }));
}

export default function CashSettlementPage() {
  const { selectedPaperId } = usePaperContext();
  const paperId = selectedPaperId ?? 0;
  const cashQuery = useCashSettlement(paperId);
  const expenseTypesQuery = useActiveExpenseTypes();
  const employeesQuery = useActiveEmployees();
  const banksQuery = useActiveBanks();

  const [expenseRows, setExpenseRows] = useState<RouteExpenseDraft[]>([]);
  const [deletedExpenseIds, setDeletedExpenseIds] = useState<number[]>([]);
  const [denominationRows, setDenominationRows] = useState<
    RouteDenominationDraft[]
  >([]);
  const [directRows, setDirectRows] = useState<DirectCollectionDraft[]>([]);
  const [deletedEmployeeIds, setDeletedEmployeeIds] = useState<number[]>([]);
  const [depositRows, setDepositRows] = useState<BankDepositDraft[]>([]);
  const [deletedDepositIds, setDeletedDepositIds] = useState<number[]>([]);

  const data = cashQuery.data;

  // Token returned by the last save made from this screen. Data that carries it
  // is our own write, so it must not wipe edits typed in the other sections.
  const ownTokenRef = useRef<string | null>(null);

  const resetAll = useCallback((view: CashSettlementView) => {
    setExpenseRows(makeExpenseDrafts(view.routeExpenses));
    setDeletedExpenseIds([]);
    setDenominationRows(makeDenominationDrafts(view));
    setDirectRows(makeDirectDrafts(view.directCollections));
    setDeletedEmployeeIds([]);
    setDepositRows(makeDepositDrafts(view.bankDeposits));
    setDeletedDepositIds([]);
  }, []);

  const save = useSaveCashSettlement({
    // CS-18.8: a save resets only the section that was saved.
    onSaved: (result, variables) => {
      ownTokenRef.current = result.cashSettlementUpdatedAt;

      switch (variables.section) {
        case "route-expenses":
          setExpenseRows(makeExpenseDrafts(result.routeExpenses));
          setDeletedExpenseIds([]);
          break;
        case "route-denominations":
          setDenominationRows(makeDenominationDrafts(result));
          break;
        case "direct-collections":
          setDirectRows(makeDirectDrafts(result.directCollections));
          setDeletedEmployeeIds([]);
          break;
        case "bank-deposits":
          setDepositRows(makeDepositDrafts(result.bankDeposits));
          setDeletedDepositIds([]);
          break;
      }
    },
    // CS-18.6: the sheet changed under us (stale token, exhausted retry):
    // discard every unsaved edit; the query reloads.
    onConflict: () => {
      ownTokenRef.current = null;
      if (cashQuery.data) resetAll(cashQuery.data);
    },
  });

  useEffect(() => {
    if (!data) return;
    if (data.cashSettlementUpdatedAt === ownTokenRef.current) return;

    resetAll(data);
  }, [data, resetAll]);

  if (selectedPaperId === null) {
    return (
      <div className="py-12 text-center text-sm text-destructive">
        No paper selected. Please select a paper to view cash settlement.
      </div>
    );
  }

  const masterLoading =
    expenseTypesQuery.isLoading ||
    employeesQuery.isLoading ||
    banksQuery.isLoading;

  if (cashQuery.isLoading || masterLoading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading cash settlement...
      </div>
    );
  }

  const queryError =
    cashQuery.error ??
    expenseTypesQuery.error ??
    employeesQuery.error ??
    banksQuery.error;

  if (queryError || !data) {
    return (
      <div className="py-12 text-center text-sm text-destructive">
        {extractErrorMessage(queryError, "Failed to load cash settlement.")}
      </div>
    );
  }

  const cashData = data;
  const permissions = cashData.workflow.permissions;

  function handleRefresh() {
    void cashQuery.refetch();
  }

  function handleExpenseChange(
    draftKey: string,
    update: Partial<RouteExpenseDraft>,
  ) {
    setExpenseRows((rows) =>
      rows.map((row) =>
        row.draftKey === draftKey ? { ...row, ...update } : row,
      ),
    );
  }

  function handleAddExpense(sheetId: number) {
    const route = cashData.routeSettlements.find(
      (item) => item.sheetId === sheetId,
    );
    const firstType = expenseTypesQuery.data?.[0];

    if (!route || !firstType) {
      toast.add({
        title: "Cannot add expense",
        description: "No active expense types are available.",
        type: "error",
      });
      return;
    }

    setExpenseRows((rows) => [
      ...rows,
      {
        draftKey: newKey("expense"),
        sheetId,
        routeName: route.routeName,
        expenseTypeId: firstType.id,
        expenseTypeName: firstType.name,
        amount: 0,
      },
    ]);
  }

  function handleRemoveExpense(row: RouteExpenseDraft) {
    setExpenseRows((rows) =>
      rows.filter((item) => item.draftKey !== row.draftKey),
    );
    if (row.id !== undefined) {
      setDeletedExpenseIds((ids) =>
        ids.includes(row.id!) ? ids : [...ids, row.id!],
      );
    }
  }

  function handleSaveExpenses() {
    if (
      expenseRows.some(
        (row) =>
          row.expenseTypeId < 1 ||
          !Number.isFinite(row.amount) ||
          row.amount < 0.01 ||
          row.amount > 10000000,
      )
    ) {
      toast.add({
        title: "Invalid expense",
        description:
          "Every expense needs an active type and an amount from ₹0.01 to ₹10,000,000.",
        type: "error",
      });
      return;
    }

    save.mutate({
      section: "route-expenses",
      paperId,
      payload: {
        expenses: expenseRows.map(({ id, sheetId, expenseTypeId, amount }) => ({
          ...(id === undefined ? {} : { id }),
          sheetId,
          expenseTypeId,
          amount,
        })),
        ...(deletedExpenseIds.length > 0 ? { deletedExpenseIds } : {}),
        expectedUpdatedAt: cashData.cashSettlementUpdatedAt,
      },
    });
  }

  function handleDenominationChange(
    sheetId: number,
    field: DenominationField,
    value: number,
  ) {
    setDenominationRows((rows) =>
      rows.map((row) =>
        row.sheetId === sheetId ? { ...row, [field]: value } : row,
      ),
    );
  }

  function handleSaveDenominations() {
    save.mutate({
      section: "route-denominations",
      paperId,
      payload: {
        denominations: denominationRows.map((row) => ({
          sheetId: row.sheetId,
          note2000: row.note2000,
          note500: row.note500,
          note200: row.note200,
          note100: row.note100,
          note50: row.note50,
          note20: row.note20,
          note10: row.note10,
          coins: row.coins,
        })),
        expectedUpdatedAt: cashData.cashSettlementUpdatedAt,
      },
    });
  }

  function handleAddDirect() {
    const employee = employeesQuery.data?.find(
      (item) => !directRows.some((row) => row.employeeId === item.id),
    );

    if (!employee) {
      toast.add({
        title: "Cannot add direct collection",
        description:
          "All active employees are already listed or none are available.",
        type: "error",
      });
      return;
    }

    setDirectRows((rows) => [
      ...rows,
      {
        draftKey: newKey("direct"),
        employeeId: employee.id,
        employeeName: employee.name,
        ...EMPTY_DENOMINATIONS,
      },
    ]);
    setDeletedEmployeeIds((ids) => ids.filter((id) => id !== employee.id));
  }

  function handleDirectChange(
    draftKey: string,
    update: Partial<DirectCollectionDraft>,
  ) {
    setDirectRows((rows) =>
      rows.map((row) =>
        row.draftKey === draftKey ? { ...row, ...update } : row,
      ),
    );
  }

  function handleDirectAmountChange(
    draftKey: string,
    field: DenominationField,
    value: number,
  ) {
    handleDirectChange(draftKey, { [field]: value });
  }

  function handleRemoveDirect(row: DirectCollectionDraft) {
    setDirectRows((rows) =>
      rows.filter((item) => item.draftKey !== row.draftKey),
    );
    if (row.id !== undefined) {
      setDeletedEmployeeIds((ids) =>
        ids.includes(row.employeeId) ? ids : [...ids, row.employeeId],
      );
    }
  }

  function handleSaveDirect() {
    if (directRows.some((row) => row.employeeId < 1)) {
      toast.add({
        title: "Invalid employee",
        description: "Select an employee for every direct collection row.",
        type: "error",
      });
      return;
    }

    save.mutate({
      section: "direct-collections",
      paperId,
      payload: {
        directCollections: directRows.map(
          ({
            employeeId,
            note2000,
            note500,
            note200,
            note100,
            note50,
            note20,
            note10,
            coins,
          }) => ({
            employeeId,
            note2000,
            note500,
            note200,
            note100,
            note50,
            note20,
            note10,
            coins,
          }),
        ),
        ...(deletedEmployeeIds.length > 0 ? { deletedEmployeeIds } : {}),
        expectedUpdatedAt: cashData.cashSettlementUpdatedAt,
      },
    });
  }

  function handleAddDeposit() {
    const bank = banksQuery.data?.[0];

    if (!bank) {
      toast.add({
        title: "Cannot add deposit",
        description: "No active banks are available.",
        type: "error",
      });
      return;
    }

    setDepositRows((rows) => [
      ...rows,
      {
        draftKey: newKey("deposit"),
        bankId: bank.id,
        bankName: bank.name,
        ...EMPTY_DENOMINATIONS,
      },
    ]);
  }

  function handleDepositChange(
    draftKey: string,
    update: Partial<BankDepositDraft>,
  ) {
    setDepositRows((rows) =>
      rows.map((row) =>
        row.draftKey === draftKey ? { ...row, ...update } : row,
      ),
    );
  }

  function handleDepositAmountChange(
    draftKey: string,
    field: DenominationField,
    value: number,
  ) {
    handleDepositChange(draftKey, { [field]: value });
  }

  function handleRemoveDeposit(row: BankDepositDraft) {
    setDepositRows((rows) =>
      rows.filter((item) => item.draftKey !== row.draftKey),
    );
    if (row.id !== undefined) {
      setDeletedDepositIds((ids) =>
        ids.includes(row.id!) ? ids : [...ids, row.id!],
      );
    }
  }

  function handleSaveDeposits() {
    if (depositRows.some((row) => row.bankId < 1)) {
      toast.add({
        title: "Invalid bank",
        description: "Select a bank for every deposit row.",
        type: "error",
      });
      return;
    }

    save.mutate({
      section: "bank-deposits",
      paperId,
      payload: {
        bankDeposits: depositRows.map(
          ({
            id,
            bankId,
            note2000,
            note500,
            note200,
            note100,
            note50,
            note20,
            note10,
            coins,
          }) => ({
            ...(id === undefined ? {} : { id }),
            bankId,
            note2000,
            note500,
            note200,
            note100,
            note50,
            note20,
            note10,
            coins,
          }),
        ),
        ...(deletedDepositIds.length > 0 ? { deletedDepositIds } : {}),
        expectedUpdatedAt: cashData.cashSettlementUpdatedAt,
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <CashSettlementToolbar
        status={cashData.workflow.status}
        onRefresh={handleRefresh}
        isRefreshing={cashQuery.isFetching}
      />

      <CashSettlementSubmission submission={cashData.submission} />

      <CashSettlementSummary
        summary={cashData.summary}
        reopened={cashData.workflow.status === "REOPENED"}
      />

      <RouteSettlementOverview rows={cashData.routeSettlements} />

      <RouteExpensesSection
        routes={cashData.routeSettlements}
        rows={expenseRows}
        expenseTypes={expenseTypesQuery.data ?? []}
        editable={permissions.canEditRouteExpenses}
        isSaving={save.isPending}
        onChange={handleExpenseChange}
        onAdd={handleAddExpense}
        onRemove={handleRemoveExpense}
        onSave={handleSaveExpenses}
      />

      <RouteDenominationsSection
        rows={denominationRows}
        settlements={cashData.routeSettlements}
        editable={permissions.canEditRouteDenominations}
        isSaving={save.isPending}
        onChange={handleDenominationChange}
        onSave={handleSaveDenominations}
      />

      <DirectCollectionsSection
        rows={directRows}
        employees={employeesQuery.data ?? []}
        editable={permissions.canEditDirectCollections}
        isSaving={save.isPending}
        onAdd={handleAddDirect}
        onChange={handleDirectChange}
        onChangeAmount={handleDirectAmountChange}
        onRemove={handleRemoveDirect}
        onSave={handleSaveDirect}
      />

      <BankDepositsSection
        rows={depositRows}
        banks={banksQuery.data ?? []}
        editable={permissions.canEditBankDeposits}
        isSaving={save.isPending}
        onAdd={handleAddDeposit}
        onChange={handleDepositChange}
        onChangeAmount={handleDepositAmountChange}
        onRemove={handleRemoveDeposit}
        onSave={handleSaveDeposits}
      />
    </div>
  );
}
