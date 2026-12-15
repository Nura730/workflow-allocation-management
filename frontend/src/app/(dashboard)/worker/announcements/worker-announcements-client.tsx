"use client";

import * as React from "react";
import { CheckCircle2, Megaphone, Search } from "lucide-react";
import { markAnnouncementReadAction } from "@/features/announcements/actions";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Announcement } from "@/types/database";

export interface WorkerAnnouncementRow extends Announcement {
  isRead: boolean;
}

export function WorkerAnnouncementsClient({
  announcements,
  timezone,
}: {
  announcements: WorkerAnnouncementRow[];
  timezone: string;
}) {
  const [search, setSearch] = React.useState("");
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">(
    "all"
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (readFilter === "unread" && a.isRead) return false;
      if (readFilter === "read" && !a.isRead) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
      );
    });
  }, [announcements, search, readFilter]);

  const unreadCount = announcements.filter((a) => !a.isRead).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Announcements</h1>
        <p className="text-xs text-muted-foreground">
          {unreadCount} unread company notice{unreadCount === 1 ? "" : "s"}.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements..."
            className="pl-8"
          />
        </div>
        <Select
          value={readFilter}
          onChange={(e) =>
            setReadFilter(e.target.value as "all" | "unread" | "read")
          }
          className="h-9 w-40"
          aria-label="Filter announcements by read status"
        >
          <option value="all">All ({announcements.length})</option>
          <option value="unread">Unread ({unreadCount})</option>
          <option value="read">Read ({announcements.length - unreadCount})</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center text-xs text-muted-foreground">
            <Megaphone className="mb-2 size-5" />
            No announcements to display.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => (
            <Card
              key={a.id}
              className={a.isRead ? "opacity-85" : "border-foreground/30"}
            >
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle>{a.title}</CardTitle>
                    {!a.isRead ? (
                      <Badge className="border-blue-200 bg-blue-50 text-blue-700">
                        Unread
                      </Badge>
                    ) : (
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                        Read
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="mt-1">
                    Published:{" "}
                    {formatDateTime(a.published_at ?? a.created_at, timezone)}
                  </CardDescription>
                </div>

                {!a.isRead ? (
                  <form action={markAnnouncementReadAction}>
                    <input type="hidden" name="announcementId" value={a.id} />
                    <Button type="submit" variant="outline" size="xs">
                      <CheckCircle2 className="size-3.5" />
                      Mark as Read
                    </Button>
                  </form>
                ) : null}
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {a.body}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
