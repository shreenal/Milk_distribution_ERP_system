import { FileText, Users, KeyRound, Settings, ShieldCheck } from "lucide-react";

import { NavigationGroup } from "./navigation";

export const adminNavigation: NavigationGroup[] = [
  {
    title: "Administration",
    items: [
      {
        title: "Paper Control",
        href: "/admin/papers",
        icon: FileText,
      },
      {
        title: "Users",
        href: "/admin/users",
        icon: Users,
      },
      {
        title: "Roles",
        href: "/admin/roles",
        icon: KeyRound,
      },
      {
        title: "Audit Log",
        href: "/admin/audit",
        icon: ShieldCheck,
      },
      {
        title: "Configuration",
        href: "/admin/config",
        icon: Settings,
      },
    ],
  },
];
