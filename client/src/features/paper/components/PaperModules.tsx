import { Fragment, useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Ban,
  Banknote,
  Boxes,
  ClipboardList,
  HandCoins,
  Lock,
  Package,
  Receipt,
  TriangleAlert,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/shared/components/ui/item";
import { cn } from "@/lib/utils";

import type {
  OrderPaperStatus,
  PaperRequiredAction,
  PaperSheet,
} from "../types/paper.types";

type PaperModule = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  // The readiness check reports this step as still required (PA-19.5).
  attentionAction?: PaperRequiredAction;
};

// Entered separately for each route sheet.
const SHEET_MODULES: PaperModule[] = [
  {
    title: "Orders",
    description: "Enter and review orders",
    href: "/paper/orders",
    icon: ClipboardList,
  },
  {
    title: "Client Trays",
    description: "Manage client tray calculations",
    href: "/paper/client-trays",
    icon: Boxes,
  },
  {
    title: "Collections",
    description: "Record and review collections",
    href: "/paper/collections",
    icon: HandCoins,
  },
];

// Entered once for the whole paper.
const PAPER_MODULES: PaperModule[] = [
  {
    title: "Vehicle Allocation",
    description: "Assign vehicles and routes",
    href: "/paper/vehicle-allocation",
    icon: Truck,
  },
  {
    title: "Purchase",
    description: "Record dairy purchases",
    href: "/paper/purchase",
    icon: Receipt,
    attentionAction: "SIGN_OFF_ZERO_ALLOCATION",
  },
  {
    title: "Dairy Trays",
    description: "Manage dairy tray movements",
    href: "/paper/dairy-trays",
    icon: Package,
  },
  {
    title: "Distributor Transfer",
    description: "Manage distributor transfers",
    href: "/paper/distributor-transfer",
    icon: Users,
  },
  {
    title: "Cash Settlement",
    description: "Reconcile daily cash",
    href: "/paper/cash-settlement",
    icon: Banknote,
  },
];

// What a row can honestly say with the data the API gives today: a step the
// readiness check still requires, routes with no business, and a finalized
// (locked) paper. Per-module completion is not part of the paper payload, so no
// row claims "done" or "in progress"; a row with nothing to report stays quiet
// so the exceptions are the only thing that stands out.
type ModuleState = {
  kind: "attention" | "inactive" | "locked";
  label: string;
};

type StateContext = {
  locked: boolean;
  requiredActions: PaperRequiredAction[];
  allRoutesIdle: boolean;
};

function getModuleState(
  module: PaperModule,
  scope: "route" | "paper",
  { locked, requiredActions, allRoutesIdle }: StateContext,
): ModuleState | null {
  if (
    module.attentionAction !== undefined &&
    requiredActions.includes(module.attentionAction)
  ) {
    return { kind: "attention", label: "Action required" };
  }

  if (locked) {
    return { kind: "locked", label: "Locked" };
  }

  if (scope === "route" && allRoutesIdle) {
    return { kind: "inactive", label: "No operation" };
  }

  return null;
}

function ModuleStateLabel({ state }: { state: ModuleState }) {
  if (state.kind === "attention") {
    return (
      <Badge
        variant="secondary"
        className="gap-1.5 bg-amber-500/10 text-amber-700 dark:text-amber-300"
      >
        <TriangleAlert aria-hidden="true" />
        {state.label}
      </Badge>
    );
  }

  const Icon = state.kind === "locked" ? Lock : Ban;

  return (
    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Icon className="size-3.5" aria-hidden="true" />
      {state.label}
    </span>
  );
}

// One bordered list per group. Each row is a single full-width link target
// that carries its own state, so progress reads without opening the module.
function ModuleList({
  modules,
  scope,
  context,
}: {
  modules: PaperModule[];
  scope: "route" | "paper";
  context: StateContext;
}) {
  return (
    <ItemGroup className="gap-0 overflow-hidden rounded-xl border">
      {modules.map((module, index) => {
        const Icon = module.icon;
        const state = getModuleState(module, scope, context);

        return (
          <Fragment key={module.href}>
            {index > 0 && <ItemSeparator />}

            <Link
              to={module.href}
              className="group/module block outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
            >
              <Item
                className={cn(
                  "min-h-16 rounded-none border-0 transition-colors group-hover/module:bg-muted/50",
                  state?.kind === "attention" && "bg-amber-500/5",
                )}
              >
                <ItemMedia variant="icon">
                  <Icon aria-hidden="true" />
                </ItemMedia>

                <ItemContent>
                  <ItemTitle>{module.title}</ItemTitle>
                  <ItemDescription>{module.description}</ItemDescription>
                </ItemContent>

                <ItemActions>
                  {state && <ModuleStateLabel state={state} />}

                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </ItemActions>
              </Item>
            </Link>
          </Fragment>
        );
      })}
    </ItemGroup>
  );
}

function ModuleGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const headingId = useId();

  return (
    <div role="group" aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-0.5">
        <h3 id={headingId} className="text-sm font-semibold">
          {title}
        </h3>

        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {children}
    </div>
  );
}

type PaperModulesProps = {
  status: OrderPaperStatus;
  // From the readiness check, if it has been run.
  requiredActions: PaperRequiredAction[];
  sheets: PaperSheet[];
  // e.g. "6 routes, 1 with no operation".
  routeSummary?: string;
  // The per-route "no operation" switches, shown with the route modules.
  routes?: ReactNode;
};

// The work itself, under its own heading. The two groups sit side by side
// once the section is wide enough (container query, so the sidebar state does
// not matter) and stack below that.
export default function PaperModules({
  status,
  requiredActions,
  sheets,
  routeSummary,
  routes,
}: PaperModulesProps) {
  const headingId = useId();

  const locked = status === "FINALIZED";

  const context: StateContext = {
    locked,
    requiredActions,
    allRoutesIdle:
      sheets.length > 0 && sheets.every((sheet) => sheet.no_operation),
  };

  return (
    <section aria-labelledby={headingId} className="@container/work space-y-5">
      <div className="space-y-0.5">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Work
        </h2>

        <p className="text-sm text-muted-foreground">
          {locked
            ? "This paper is finalized and locked."
            : "Open a module to enter or review its data."}
        </p>
      </div>

      <div className="grid gap-8 @4xl/work:grid-cols-2 @4xl/work:items-start">
        <ModuleGroup
          title="By route"
          description={`Entered separately for each route${
            routeSummary ? ` · ${routeSummary}` : ""
          }.`}
        >
          <ModuleList modules={SHEET_MODULES} scope="route" context={context} />

          {routes}
        </ModuleGroup>

        <ModuleGroup
          title="Whole paper"
          description="Entered once for the whole paper."
        >
          <ModuleList modules={PAPER_MODULES} scope="paper" context={context} />
        </ModuleGroup>
      </div>
    </section>
  );
}
