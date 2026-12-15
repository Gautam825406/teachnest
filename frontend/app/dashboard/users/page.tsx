"use client";
import { useEffect, useState } from "react";
import CrudPage, { type CrudOption } from "@/components/CrudPage";
import { apiFetch, getStoredUser } from "@/lib/api";

interface RoleRow { id: number | string; name: string }

export default function Page() {
  // Offer this institute's real roles (from the Roles page). "Admin" gives full
  // control of the institute, so only an Admin is offered it (the API enforces this too).
  const [roleOptions, setRoleOptions] = useState<CrudOption[]>([{ value: "Teacher", label: "Teacher" }]);
  useEffect(() => {
    const isAdmin = getStoredUser()?.is_admin === true;
    apiFetch<RoleRow[]>("/roles")
      .then((roles) => {
        const opts = (roles || [])
          .filter((r) => isAdmin || r.name.toLowerCase() !== "admin")
          .map((r) => ({ value: r.name, label: r.name.toLowerCase() === "admin" ? "Admin (full control of this institute)" : r.name }));
        if (opts.length) setRoleOptions(opts);
      })
      .catch(() => undefined);
  }, []);

  return (
    <CrudPage
      title="Users"
      subtitle="Manage admin panel users and their roles. A role's permissions are set on the Roles page."
      endpoint="/users"
      itemLabel="User"
      searchPlaceholder="Search users..."
      fields={[
        { key: "username", label: "Username", required: true, placeholder: "e.g. admin2" },
        { key: "email", label: "Email", type: "email", required: true, placeholder: "user@example.com" },
        { key: "password", label: "Password", placeholder: "Set a password (required for new users)", hint: "Leave blank when editing to keep the current password." },
        { key: "role", label: "Role", type: "select", required: true, options: roleOptions },
      ]}
      columns={[
        { key: "username", label: "USERNAME" },
        { key: "email", label: "EMAIL" },
        { key: "role", label: "ROLE", format: "badge" },
      ]}
    />
  );
}
