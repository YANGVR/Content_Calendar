# 원본 삭제 시 연인에게 복사된 섬네일 사라짐

- 증상: 직접 추가 콘텐츠를 연인에게 복사하면 같은 `image_path`를 함께 쓴다. 원본을 만든 사람이 그 콘텐츠를 삭제하면 `lib/contents/actions.ts`의 `deleteContent`가 Storage 파일을 지워, 연인 쪽 복사본의 섬네일이 비게 된다.
- 근거: `supabase/migrations/20261130115007_couple_log.sql`의 `private.add_couple_records`와 `deleteContent` 코드. 실행 중인 앱에서 재현하지는 않았다.
- 다음 단계: 다른 콘텐츠가 같은 경로를 쓰면 파일을 남기거나, 복사할 때 파일도 상대 폴더로 복제한다.
