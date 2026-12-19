import { RolesTable } from "../components/RolesTable";
import { useRoles } from "../queries/useRoles";

import { MasterPageHeader, MasterPageState } from "@/features/masters/shared/components";

export default function RolesPage() {
  const { data, isLoading, isError, isFetching, error, refetch } = useRoles();

  const items = data ?? [];

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Roles"
        description="Roles are fixed to ADMIN and EMPLOYEE. They cannot be created, renamed or deleted."
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading roles..."
        errorMessage="Failed to load roles."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <RolesTable roles={items} />
      </MasterPageState>
    </div>
  );
}
