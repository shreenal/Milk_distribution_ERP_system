import {
  Package,
  Users,
  Building2,
  Car,
  Milk,
  Boxes,
  Tags,
  Layers,
  UserRound,
  FolderTree,
  Landmark,
  Receipt,
  PackageOpen,
  Ruler,
  Box,
  Shapes,
  ContactRound,
} from "lucide-react";

import { NavigationGroup } from "./navigation";

export const masterNavigation: NavigationGroup[] = [
  {
    title: "Master Data",
    items: [
      {
        title: "Products",
        href: "/masters/products",
        icon: Package,
      },
      {
        title: "Product Groups",
        href: "/masters/product-groups",
        icon: FolderTree,
      },
      {
        title: "Product Types",
        href: "/masters/product-types",
        icon: Shapes,
      },
      {
        title: "Packaging Types",
        href: "/masters/packaging-types",
        icon: PackageOpen,
      },
      {
        title: "Order Unit Types",
        href: "/masters/order-unit-types",
        icon: Ruler,
      },
      {
        title: "Product Order Units",
        href: "/masters/product-order-units",
        icon: Box,
      },
      {
        title: "Clients",
        href: "/masters/clients",
        icon: Users,
      },
      {
        title: "Distributors",
        href: "/masters/distributors",
        icon: Building2,
      },
      {
        title: "Vehicles",
        href: "/masters/vehicles",
        icon: Car,
      },
      {
        title: "Drivers",
        href: "/masters/drivers",
        icon: UserRound,
      },
      {
        title: "Dairies",
        href: "/masters/dairies",
        icon: Milk,
      },
      {
        title: "Brands",
        href: "/masters/brands",
        icon: Tags,
      },
      {
        title: "Groups",
        href: "/masters/groups",
        icon: Layers,
      },
      {
        title: "Trays",
        href: "/masters/trays",
        icon: Boxes,
      },
      {
        title: "Employees",
        href: "/masters/employees",
        icon: ContactRound,
      },
      {
        title: "Banks",
        href: "/masters/banks",
        icon: Landmark,
      },
      {
        title: "Expense Type",
        href: "/masters/expense-types",
        icon: Receipt,
      },
    ],
  },
];
