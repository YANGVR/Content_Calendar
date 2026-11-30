import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { signOut } from "@/lib/auth/actions";
import { removeCouple } from "@/lib/couple/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { getCoupleState } from "@/lib/couple/queries";
import { removeFriendship } from "@/lib/friends/actions";
import { listFriendships } from "@/lib/friends/queries";
import { NicknameForm } from "@/lib/profile/nickname-form";
import { VisibilitySwitch } from "@/lib/profile/visibility-switch";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  // getClaims verifies the token; never authorize from getSession on the server.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) {
    redirect("/login");
  }

  const [{ data: profile }, { couple }, { friends }] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, nickname, is_public")
      .eq("id", userId)
      .single(),
    getCoupleState(),
    listFriendships(),
  ]);

  return (
    <>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1>설정</h1>
          </CardTitle>
          <CardDescription>
            아이디 <span className="font-medium text-foreground">{profile?.username}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <NicknameForm nickname={profile?.nickname ?? ""} />
          <VisibilitySwitch isPublic={profile?.is_public ?? true} />
          {couple && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">연인</span>
                <span className="truncate text-sm text-muted-foreground">
                  {couple.other.nickname} @{couple.other.username}
                </span>
              </div>
              <ConfirmButton
                label="연결 끊기"
                title={`${couple.other.nickname}님과의 연결을 끊을까요?`}
                description="연인란은 사라지고 되돌릴 수 없어요. 두 사람의 개인 기록은 그대로 남아요."
                action={removeCouple.bind(null, couple.id)}
              />
            </div>
          )}
          {friends.length > 0 && (
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium">친구 {friends.length}</span>
              <ul className="flex flex-col gap-3">
                {friends.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm text-muted-foreground">
                      {f.other.nickname} @{f.other.username}
                    </span>
                    <ConfirmButton
                      label="친구 삭제"
                      title={`${f.other.nickname}님을 친구에서 삭제할까요?`}
                      description={
                        couple?.other.id === f.other.id
                          ? "서로의 기록을 볼 수 없게 되고, 연인 연결도 끊겨 연인란이 사라져요. 두 사람의 개인 기록은 그대로 남아요."
                          : "서로의 시청 기록을 더 이상 볼 수 없어요."
                      }
                      action={removeFriendship.bind(null, f.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form action={signOut}>
            <Button type="submit" variant="outline">
              로그아웃
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
