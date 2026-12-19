# 변경 내역 (Arphic Public License §2a)

이 파일은 AnimCJK(git 3e1253b 2026-10-16)와 Make Me a Hanzi(git bddc96d4 2026-03-08)의 획 그래픽을 바꾼 것이에요.
바꾼 날: 2026-11-28. 바꾼 곳: ZZXXCCVV 팀(한자 무브, https://hanzi.zzxxccvv.com).

- 형식 변환: graphics*.txt 의 획 윤곽·중심선을 한 줄 JSON(StrokeSet)으로 옮겼어요.
- 중심선 좌표를 y 아래 방향(900 - y)으로 뒤집고 정수로 반올림했어요. 윤곽 경로(d)는 원본 그대로예요(flip 표시).
- 획마다 KanjiVG 획 유형(t)을 기하 대응으로 붙였어요(획 이름용).
- 한국 참고 필순(country=kr)의 일부는 대만·중국 대륙·일본 원천의 획을 다른 원천의 순서대로 다시 늘어놓은 것이에요(운영자 검수, review=reference).

이 파일은 Arphic Public License로 누구나 자유롭게 쓸 수 있어요. 라이선스 원문은 ARPHICPL.TXT 에 있어요.
