"use client";

import React from "react";
import { ClipboardList } from "lucide-react";
import type { AdminAuditLog } from "@/types/ecommerce";

interface AdminAuditLogPanelProps {
  logs: AdminAuditLog[];
}

export function AdminAuditLogPanel({ logs }: AdminAuditLogPanelProps) {
  return (
    <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-neutral-200 flex items-center gap-2">
        <ClipboardList className="w-4 h-4 text-[#A98B5E]" />
        <h2 className="text-base font-semibold text-neutral-900">
          Admin Activity Audit Log ({logs.length})
        </h2>
      </div>
      {logs.length === 0 ? (
        <p className="py-14 text-center text-sm text-neutral-500">
          No admin audit events recorded yet. Customer blocks/deletions, order status changes, and payment updates appear here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b text-[11px] uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Change</th>
                <th className="px-4 py-3">Admin UID</th>
                <th className="px-4 py-3">Remarks</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-semibold uppercase text-neutral-900">
                    {log.action.replace(/_/g, " ")}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {log.targetType}:{log.targetId}
                  </td>
                  <td className="px-4 py-3">
                    {log.previousValue || "—"} →{" "}
                    <strong>{log.newValue || "—"}</strong>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-neutral-500">
                    {log.adminUid}
                  </td>
                  <td className="px-4 py-3 text-neutral-600">
                    {log.remarks || "—"}
                  </td>
                  <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
