import { FileText, History } from "lucide-react";
import { NavigationGroup } from "./navigation";

export const dailyNavigation: NavigationGroup[] = [
  {
    title: "Daily Operations",
    items: [
      {
        title: "Daily Papers",
        href: "/paper",
        icon: FileText,
      },
      {
        title: "Paper History",
        href: "/paper/history",
        icon: History,
      },
    ],
  },
];
