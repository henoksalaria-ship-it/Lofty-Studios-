// @ts-nocheck
import { Card } from "@/components/ui/card";
import type { ReactNode } from "react";

type Col<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
};

export function DataTable<T>({
  rows,
  cols,
  empty = "No data yet.",
}: {
  rows: T[];
  cols: Col<T>[];
  empty?: string;
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              {cols.map((c) => (
                <th
                  key={c.header}
                  className={`text-left font-medium px-4 py-2.5 ${c.className ?? ""}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={cols.length} className="px-4 py-12 text-center text-muted-foreground">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={i} className="border-t hover:bg-muted/30">
                  {cols.map((c) => (
                    <td key={c.header} className={`px-4 py-2.5 ${c.className ?? ""}`}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
