import { createHashRouter, Navigate } from "react-router-dom";

import { ProtectedRoute } from "./ProtectedRoute";
import { RequireRole } from "./RequireRole";
import RootLayout from "@/app/layout/RootLayout";
import { LoginPage } from "@/features/auth";
import PaperHistoryPage from "@/features/paper/pages/PaperHistoryPage";

import {
  PapersPage,
  PaperLayout,
  OrdersPage,
  CollectionsPage,
  PurchasePage,
  VehicleAllocationPage,
  DistributorTransferPage,
  CashSettlementPage,
  DairyTraysPage,
  ClientTraysPage,
  PaperProviderLayout,
  SheetLevelLayout,
} from "@/features/paper";
import {
  ClientsPage,
  ProductsPage,
  ProductGroupsPage,
  ProductTypesPage,
  PackagingTypesPage,
  OrderUnitTypesPage,
  VehiclesPage,
  BanksPage,
  EmployeesPage,
  DistributorsPage,
  BrandsPage,
  DairiesPage,
  DriversPage,
  GroupsPage,
  TraysPage as MasterTraysPage,
  ExpenseTypesPage,
  MastersWorkspace,
  ProductOrderUnitsPage,
} from "@/features/masters";

import {
  UsersPage,
  RolesPage,
  AuditPage,
  ConfigPage,
  PaperControlPage,
} from "@/features/admin";

export const router = createHashRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },

  {
    element: <ProtectedRoute />,
    children: [
      {
        index: true,
        element: <Navigate to="/paper" replace />,
      },
      {
        element: <PaperProviderLayout />,
        children: [
          // DAILY / PAPER WORKSPACE
          {
            path: "/paper",
            element: <RootLayout />,
            children: [
              {
                path: "history",
                element: <PaperHistoryPage />,
              },
              {
                element: <PaperLayout />,
                children: [
                  {
                    index: true,
                    element: <PapersPage />,
                  },

                  {
                    element: <SheetLevelLayout />,
                    children: [
                      // Sheet-level modules
                      {
                        path: "orders",
                        element: <OrdersPage />,
                      },
                      {
                        path: "client-trays",
                        element: <ClientTraysPage />,
                      },
                      {
                        path: "collections",
                        element: <CollectionsPage />,
                      },
                    ],
                  },
                  // Paper-level modules
                  {
                    path: "vehicle-allocation",
                    element: <VehicleAllocationPage />,
                  },
                  {
                    path: "purchase",
                    element: <PurchasePage />,
                  },
                  {
                    path: "dairy-trays",
                    element: <DairyTraysPage />,
                  },
                  {
                    path: "distributor-transfer",
                    element: <DistributorTransferPage />,
                  },
                  {
                    path: "cash-settlement",
                    element: <CashSettlementPage />,
                  },
                ],
              },
            ],
          },
          // MASTER DATA
          {
            path: "/masters",
            element: (
              <RequireRole roles={["ADMIN"]}>
                <RootLayout />
              </RequireRole>
            ),
            children: [
              {
                index: true,
                element: <MastersWorkspace />,
              },
              {
                path: "products",
                element: <ProductsPage />,
              },
              {
                path: "product-groups",
                element: <ProductGroupsPage />,
              },
              {
                path: "product-types",
                element: <ProductTypesPage />,
              },
              {
                path: "packaging-types",
                element: <PackagingTypesPage />,
              },
              {
                path: "order-unit-types",
                element: <OrderUnitTypesPage />,
              },
              {
                path: "product-order-units",
                element: <ProductOrderUnitsPage />,
              },
              {
                path: "clients",
                element: <ClientsPage />,
              },
              {
                path: "distributors",
                element: <DistributorsPage />,
              },
              {
                path: "vehicles",
                element: <VehiclesPage />,
              },
              {
                path: "drivers",
                element: <DriversPage />,
              },
              {
                path: "dairies",
                element: <DairiesPage />,
              },
              {
                path: "brands",
                element: <BrandsPage />,
              },
              {
                path: "groups",
                element: <GroupsPage />,
              },
              {
                path: "trays",
                element: <MasterTraysPage />,
              },
              {
                path: "employees",
                element: <EmployeesPage />,
              },
              {
                path: "banks",
                element: <BanksPage />,
              },
              {
                path: "expense-types",
                element: <ExpenseTypesPage />,
              },
            ],
          },

          // ADMINISTRATION
          {
            path: "/admin",
            element: (
              <RequireRole roles={["ADMIN"]}>
                <RootLayout />
              </RequireRole>
            ),
            children: [
              {
                path: "papers",
                element: <PaperControlPage />,
              },
              {
                path: "users",
                element: <UsersPage />,
              },
              {
                path: "roles",
                element: <RolesPage />,
              },
              {
                path: "audit",
                element: <AuditPage />,
              },
              {
                path: "config",
                element: <ConfigPage />,
              },
            ],
          },
        ],
      },
    ],
  },
]);
