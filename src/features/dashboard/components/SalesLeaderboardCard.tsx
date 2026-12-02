"use client";

import React from "react";
import { Trophy, Award } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { LeaderboardData } from "../types";

interface SalesLeaderboardCardProps {
  leaderboard: LeaderboardData | null;
}

export function SalesLeaderboardCard({ leaderboard }: SalesLeaderboardCardProps) {
  const rankings = leaderboard?.rankings || [];

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3 border-b border-border/40">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-amber-500" />
            Commercial Sales Leaderboard
          </CardTitle>
          <Badge variant="outline" className="text-[10px]">
            Ranked by Attainment
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="pt-3">
        {rankings.length > 0 ? (
          <div className="divide-y divide-border/50">
            {rankings.map((rep) => (
              <div
                key={rep.userId}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`h-6 w-6 rounded-full flex items-center justify-center font-bold text-[11px] ${
                      rep.rank === 1
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : rep.rank === 2
                        ? "bg-slate-300 dark:bg-slate-700 text-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {rep.rank}
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">{rep.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {rep.activitiesCompleted} Activities Logged
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-bold text-foreground">
                    {rep.dealsWon} Won Deals
                  </span>
                  <p className="text-[11px] text-muted-foreground">
                    {rep.leadsConverted} Converted
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-1.5">
            <Award className="h-6 w-6 text-muted-foreground/40" />
            Leaderboard rankings will calibrate as deals close.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
