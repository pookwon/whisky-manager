import type { RiskFlag } from './types.js'

/**
 * Every risk flag has a label, enforced by the compiler rather than by anyone
 * remembering. Adding a flag to `RiskFlag` without naming it here fails the
 * build, instead of reaching the approval queue as a raw enum name.
 */
const RISK_LABEL: Record<RiskFlag, string> = {
  VARIABLE_EXTRACTION_FAILED: '치환 실패',
  STRUCTURE_CHANGED: '구조 변경',
  ENDPOINT_MISMATCH: '엔드포인트 불일치',
  COMMENT_CHECK_FAILED: '댓글 확인 실패',
  AUTHOR_UNKNOWN: '작성자 미상',
}

/**
 * Every word the tool says to its operator, in one place.
 *
 * The app manages one Korean cafe and has never had a second locale, so the
 * strings are simply the strings — no key indirection, no runtime lookup, no
 * translation library. What that buys is the compiler: `TEXT.run.confrim` is a
 * build error, where `t('run.confrim')` used to reach the screen as its own key.
 *
 * Text that takes a value is a function for the same reason. Forgetting the
 * value cannot leave `{{count}}` on screen, because it will not compile — which
 * is the failure the old wording tests existed to catch at runtime.
 *
 * Lives in `shared` because three surfaces speak to the operator: the renderer,
 * the tray menu in the main process, and anything else that has to name the app.
 */
/** A collection run's ending, as the two screens that name it share it. */
const COLLECTION_RUN_STATUS = {
  running: '진행 중',
  succeeded: '완료',
  partial: '일부만',
  failed: '중단',
  interrupted: '멈춤',
} as const

export type CollectionRunStatus = keyof typeof COLLECTION_RUN_STATUS

/** Why a press to start a walk did nothing; both member walks and the search backfill answer with these. */
const MEMBER_START_REFUSED = {
  NO_STORAGE: '수집 저장소가 없어 시작하지 못했습니다.',
  ALREADY_RUNNING: '이미 수집이 돌고 있습니다.',
  BRIDGE_OFFLINE: '확장이 연결되어 있지 않습니다.',
  STOP_RUNNING_FIRST: '수집이 도는 중입니다. 중지한 뒤에 다시 시도하세요.',
  NO_JOB: '시작된 회원 수집이 없습니다.',
  JOB_FINISHED: '전체 회원을 이미 옮겼습니다. 신규는 매일 자동으로 보탭니다.',
  STEP_FAILED: '다음 단계를 준비하지 못했습니다. 최근 기록의 오류를 보세요.',
}

/** `at` is `MM-DD HH:MM` KST. Used by the collection screen's step wording. */
const TURN_FAILED_LINE = (at: string, stopReason: string): string => `${at} 차례가 실행을 남기지 못하고 끝났습니다 · ${stopReason}`

export const TEXT = {
  app: {
    title: '네이버 카페 관리',
    actionFailed: (message: string) => `작업이 실패했습니다: ${message}`,
  },
  nav: {
    dashboard: '대시보드',
    log: '최근 기록',
    approvals: '승인 큐',
    templates: '문구',
    settings: '자동화 설정',
    collection: '게시판 수집',
    collectionStatus: '수집 현황',
    collectionSettings: '수집 설정',
    members: '회원 수집',
    memberStatus: '회원 현황',
    aiJoinCheck: 'AI 가입체크',
    attendance: '개근 기록',
    commonSettings: '카페 · 계정 설정',
    common: '공통',
  },
  automation: {
    welcomeComment: '환영 댓글',
    prefixReminder: '말머리 안내',
  },
  collectionSettings: {
    heading: '수집 설정',
    scheduled: '예약 수집',
    activeWindow: '활동 시간대',
    activeWindowHint: '이 시간 안에서만 자동 수집을 시작합니다. 실행 중인 작업은 시간대를 무시하고 계속됩니다.',
    startHour: '시작 시각',
    endHour: '끝 시각',
    workBlock: '한 번의 작업 길이',
    workBlockHint: (pages: number) => `${pages}쪽 정도를 이 시간 안에 읽습니다.`,
    workBlockMinutes: (minutes: number) => `${minutes}분`,
    restPeriod: '작업 사이의 휴식',
    restMinutes: (minutes: number) => `${minutes}분`,
    yieldsToSession: '가입인사 세션이 돌고 있으면 그것이 끝난 뒤로 미룹니다.',
    pace: '읽기 속도',
    paceBetween: '페이지 사이',
    paceTwenty: '20쪽마다 추가 휴지',
    paceHundred: '100쪽마다 추가 휴지',
    paceFrom: '최소',
    paceTo: '최대',
    paceSeconds: '초',
    paceWhy: '각 구간 안에서 무작위로 기다립니다. 줄일수록 빨라지지만 카페가 기계적인 읽기로 볼 위험이 커집니다. 페이지 사이는 1초보다 짧게 할 수 없습니다.',
    save: '저장',
  },
  collection: {
    heading: '수집 현황',
    running: '수집 중',
    lastRun: '마지막 수집',
    never: '아직 수집한 적이 없습니다',
    /** Pages committed, not pages requested: a rewind read is not progress. */
    pagesRead: (pages: number) => `${pages}쪽 저장`,
    newPosts: (count: number) => `신규 ${count}건`,
    reobserved: (count: number) => `재관측 ${count}건`,
    coverage: (percent: number) => `대상 구간의 ${percent}%`,
    totals: {
      posts: '수집한 글',
      observations: '관측',
      boards: '게시판',
    },
    span: '수집 구간',
    spanRange: (oldest: string, newest: string) => `${oldest} — ${newest}`,
    spanEmpty: '아직 저장된 글이 없습니다',
    /**
     * Whether a page was ever lost, read off the stored article ids. Said
     * against the cafe's own statistics, which count deleted posts too: the
     * two numbers never match, and this is where the difference is explained.
     */
    idGaps: {
      heading: '빠진 글 점검',
      clean: (deleted: number) => `유실된 페이지 없음 — 빠진 글 번호 ${deleted.toLocaleString()}개는 모두 삭제 흔적(1~2개 연속)입니다.`,
      suspects: (count: number, ids: number) =>
        `연속 ${count.toLocaleString()}곳에서 글 번호 ${ids.toLocaleString()}개가 비어 있습니다. 넓은 것부터 보입니다.`,
      hint: '글 번호는 순서대로 붙습니다. 1~2개 연속 공백은 삭제된 글이고, 한 페이지가 유실되면 50개 가까이 연속으로 빕니다.',
      gapRow: (gap: number) => `${gap.toLocaleString()}개`,
      between: (from: string, to: string) => `${from} — ${to}`,
    },
    recent: '최근 실행',
    /** A range said in days, because that is what the operator asked for. */
    targetRange: (days: number) => `최근 ${days}일`,
    targetHours: (hours: number) => `최근 ${hours}시간`,
    runStatus: COLLECTION_RUN_STATUS,
    /**
     * Storage is optional, and the two ways it can be missing need different
     * answers: one is a choice, the other is something to fix.
     */
    disabledHeading: '수집 저장소가 설정되지 않았습니다',
    disabledHow:
      '트레이 메뉴의 "수집 저장소 설정 열기"로 파일을 열어 수집 DB 주소를 적고 앱을 다시 시작하면, 수집한 글이 이 화면에 쌓입니다. 가입인사 자동화는 이것 없이도 그대로 동작합니다.',
    collectNow: '이어서 수집',
    collectNowPending: '수집 중…',
    stop: '중지',
    /** The press that landed, in the stop button's own place, until the walk has finished its page and ended. */
    stopping: '중지하는 중…',
    /** Ignoring the operating hours for the job in hand, and saying so. */
    /**
     * Said in full because it sits where '중지' otherwise sits: the two are one
     * button's worth of space, and an operator glancing at it has to know which
     * of the two they are looking at without reading the panel around it.
     */
    startSchedule: '예약 시작',
    force: '활동 시간 무시',
    forceRelease: '활동 시간 지키기',
    forcedOn: '활동 시간을 무시하고 있습니다. 이 기간을 다 옮기면 저절로 풀립니다.',
    /** A window the operator picks, as opposed to the schedule's own. */
    periodFrom: '시작 날짜',
    periodTo: '끝 날짜',
    periodRun: '이 기간 수집',
    periodHint: '고른 날짜의 0시부터 끝 날짜가 끝날 때까지를 읽습니다. 이미 저장한 글은 새 행이 아니라 그 자리에서 갱신됩니다.',
    nextRun: '다음 예정',
    nextRunNone: '예약 없음 — 직접 눌러 실행합니다',
    nextRunAt: (time: string) => `${time} 예정`,
    /** Refusals and rejections, each said as the thing the operator can fix. */
    refused: {
      NO_STORAGE: '수집 저장소가 없어 시작하지 못했습니다.',
      ALREADY_RUNNING: '이미 수집이 돌고 있습니다.',
      BRIDGE_OFFLINE: '확장이 연결되어 있지 않습니다.',
      STOP_RUNNING_FIRST: '수집이 도는 중입니다. 중지한 뒤에 기간을 바꾸세요.',
      NO_JOB: '이어받을 작업이 없습니다. 아래에서 기간을 골라 시작하세요.',
      JOB_FINISHED: '이 기간은 끝까지 옮겼습니다. 새 기간을 골라 시작하세요.',
      STEP_FAILED: '다음 단계를 준비하지 못했습니다. 최근 기록의 오류를 보세요.',
    },
    /** Replacing a job the operator has not finished, said as what it costs. */
    replace: {
      heading: '진행 중인 작업이 있습니다',
      period: (from: string, to: string) => `대상 기간 ${from} — ${to}`,
      progress: (percent: number) => `${percent}%까지 옮겼습니다`,
      progressUnknown: '아직 한 쪽도 옮기지 않았습니다',
      walkedTo: (at: string) => `${at}까지 내려왔습니다`,
      cost: '기간을 바꾸면 이 작업의 진행 위치가 사라지고 새 기간의 처음부터 시작합니다. 이미 옮긴 글은 지워지지 않습니다.',
      laterStepsCost: '이 기간의 ② 검색어 보충과 ③ 빈 글 번호 확인도 처음부터 다시 시작합니다.',
      confirm: '기간 바꾸기',
      cancel: '그대로 두기',
    },
    rejected: {
      EMPTY_RANGE: '시작 날짜가 끝 날짜보다 뒤입니다.',
      NOT_YET: '아직 오지 않은 기간입니다.',
      TOO_LONG: '한 번에 31일까지만 수집합니다.',
    },
    unavailableHeading: '수집 저장소를 쓸 수 없습니다',
    unavailable: {
      COLLECTION_CONNECTION_FAILED: 'PostgreSQL에 연결하지 못했습니다.',
      COLLECTION_AUTHENTICATION_FAILED: 'PostgreSQL 접속 계정이 거부됐습니다.',
      COLLECTION_SCHEMA_MISSING: '수집용 테이블이 아직 만들어지지 않았습니다.',
      COLLECTION_SCHEMA_MISMATCH: '저장소의 스키마가 이 버전과 다릅니다.',
      COLLECTION_MIGRATION_FILES_MISSING: '설치본에 수집용 마이그레이션이 없습니다.',
      COLLECTION_MIGRATION_FAILED: '수집용 스키마를 이 버전에 맞게 고치지 못했습니다. 쌓인 데이터는 그대로입니다.',
    },
    /** Which lists a period is read from. */
    scope: {
      heading: '읽는 목록',
      board: '게시판별',
      boardHint: '게시판마다 자기 목록을 걷습니다. 전체글 목록이 닿지 않는 오래된 기간도 닿습니다.',
      allArticles: '전체글',
      allArticlesHint: '전체글 목록 하나를 걷습니다. 최근 넉 달 안이면 이쪽이 훨씬 적게 읽습니다.',
      /** The fold the choice sits behind, naming the choice in force. */
      summary: (label: string) => `읽는 목록 · ${label}`,
    },
    boards: {
      heading: '게시판별 진행',
      summary: (done: number, total: number) => `${done} / ${total} 게시판 완료`,
      walking: (name: string) => `지금 ${name}`,
      order: '순서',
      name: '게시판',
      state: '상태',
      cursor: '내려온 위치',
      inserted: '이 작업에서 옮김',
      states: {
        waiting: '대기',
        walking: '진행',
        complete: '완료',
        horizon: '카페 한계',
        failed: '실패',
      },
      horizonHint: '카페가 이 게시판의 목록을 여기까지만 줍니다. 그 아래는 이 방법으로 닿지 않습니다.',
    },
    /** The four steps the screen reads top to bottom, in the order a collection actually goes. */
    steps: {
      list: {
        number: '①',
        title: '목록 수집',
        what: '고른 기간의 글을 게시판 목록에서 차례로 읽어 옵니다.',
        /** Both days `YYYY-MM-DD` KST; the last is the period's own last day, not the midnight after it. */
        period: (from: string, to: string) => `대상 기간 ${from} — ${to}`,
      },
      search: {
        number: '②',
        title: '검색어 보충',
        what: '목록으로 닿지 않는 오래된 글을 제목 검색으로 찾아 채웁니다.',
        notNeeded: '목록 끝에 닿은 게시판이 없어 필요 없습니다.',
      },
      probe: {
        number: '③',
        title: '빈 글 번호 확인',
        what: '검색으로도 못 찾은 글을 글 번호로 하나씩 읽어 거둡니다. 읽어도 조회수는 오르지 않습니다.',
        notNeeded: '② 보충이 끝나면 저절로 시작합니다.',
        folded: (stored: number) => `확인 완료 · 저장 ${stored.toLocaleString('ko-KR')}건`,
      },
      check: { number: '④', title: '점검', what: '모은 글의 범위와, 빠진 페이지가 없는지 보여 줍니다.' },
    },
    badges: { todo: '할 일', running: '진행 중', done: '완료', notNeeded: '필요 없음' },
    details: '자세히',
    newPeriod: '새 기간 수집',
    /** Under a button that waits for another walk: the lock is shared, so only one walks at a time. */
    otherRunning: '다른 수집이 도는 중입니다. 끝나면 누를 수 있습니다.',
    /** The panel at the top: the one thing to do now, read off the pipeline stage the screen already has. */
    next: {
      heading: '다음 할 일',
      running: {
        list: '① 목록 수집이 돌고 있습니다. 기다리면 됩니다.',
        search: '② 검색어 보충이 돌고 있습니다. 기다리면 됩니다.',
        probe: '③ 빈 글 번호 확인이 돌고 있습니다. 기다리면 됩니다.',
      },
      resume: {
        list: '① 목록 수집 차례입니다. 끝나면 ②, ③으로 저절로 이어집니다.',
        search: (board: string, position: number, count: number) =>
          `② 검색어 보충 차례입니다 · ${board} 게시판 (목록 끝에 닿은 ${count}개 중 ${position}번째). 끝나면 다음으로 저절로 이어집니다.`,
        probe: '③ 빈 글 번호 확인 차례입니다. 고른 기간 전체의 빈 번호를 읽습니다.',
      },
      pickPeriod: '① 수집할 기간을 고르세요.',
      allDone: '할 일이 없습니다. ④ 점검에서 빠진 글이 없는지만 보세요.',
      resumeList: '지금 이어서',
      pickPeriodAction: '기간 고르기',
    },
  },
  /**
   * The log screen: what the app did and complained about lately, on one
   * timeline. Debugging aid for the operator; the wording is terse on purpose.
   */
  log: {
    heading: '최근 기록',
    hint: '세션, 수집 실행, 메인 프로세스 오류를 시각순으로 보여줍니다 · 최근 200건',
    filter: '기록 종류',
    empty: '아직 기록이 없습니다',
    readFailed: '기록을 읽지 못했습니다 — 다음 새로고침에 다시 시도합니다',
    source: {
      session: '세션',
      refusal: '거절',
      collection: '수집',
      diagnostic: '오류',
    },
    /** A collection run in one line: what it stored and, if it stopped early, why. */
    collectionRun: (status: CollectionRunStatus, pages: number, posts: number, board: string | null, stopReason: string | null) =>
      [
        `수집 ${COLLECTION_RUN_STATUS[status]}`,
        `${pages}쪽 저장 · 신규 ${posts}건`,
        ...(board === null ? [] : [board]),
        ...(stopReason === null ? [] : [`중단 사유 ${stopReason}`]),
      ].join(' · '),
  },
  dashboard: {
    heading: '대시보드',
    /** What a run put away, said the same whether it has finished or not. */
    collectionStored: (pages: number, posts: number) => `${pages}쪽 저장 · 신규 ${posts}건`,
    collectionNever: '수집 기록 없음',
    /** The note on a job the month start made by itself; periods are `YYYY-MM-DD`. */
    monthStartMade: (from: string, to: string) => `월초 자동 생성 · 지난달(${from} — ${to}) 수집을 자동으로 만들었습니다.`,
    monthStartReplaced: (from: string, to: string) => `완료된 이전 작업(${from} — ${to})은 이 작업으로 교체되었습니다.`,
    /**
     * The day drawn as a band, which is the one place the screen can say
     * "nothing is running right now, and that is the schedule working" without
     * writing the sentence. The blocks that ran are filled; the rests are the
     * gaps between them.
     */
    rhythm: {
      heading: '오늘의 리듬 · KST',
      now: (time: string) => `지금 ${time}`,
      commentLane: '댓글',
      collectionLane: '수집',
      legendWindow: '활동 시간',
      legendRan: '이미 돈 블록',
      legendNext: (time: string) => `다음 블록 ${time}`,
      legendRunning: '지금 도는 블록',
      legendNoBlock: '예약된 블록 없음',
      legendNow: '지금',
      legendRest: '블록과 블록 사이의 빈칸이 휴식입니다',
    },
    /**
     * The two jobs, named as jobs. They are different kinds of thing — one runs
     * in sessions through the day, the other walks a fixed past period across
     * many runs — and the screen says so before it says anything else. A
     * comment card is titled by its automation's name.
     */
    job: {
      collection: '게시판 수집',
      /** The state word beside the name is what a first look reads. */
      /** State words, kept apart from the buttons that change state. */
      running: '진행 중',
      waiting: '대기 중',
      stopped: '정지',
      off: '꺼짐',
      unavailable: '쓸 수 없음',
    },
    /**
     * What each card keeps below its fold. The summary line is the whole of
     * what a first look needs; the numbers behind it wait for a press.
     */
    details: {
      today: '오늘 자세히',
      period: '기간 자세히',
      /** Read out for the hour bars, which a screen reader cannot see. */
      hourBars: (sent: number) => `오늘 시간대별 실행 · ${sent}건`,
      todaySummary: (executed: number, succeeded: number, failed: number, awaiting: number) =>
        [
          `오늘 실행 ${executed}`,
          `성공 ${succeeded}`,
          ...(failed > 0 ? [`실패 ${failed}`] : []),
          ...(awaiting > 0 ? [`승인 대기 ${awaiting}`] : []),
        ].join(' · '),
    },
    /**
     * Why it is quiet, said as present state rather than as the last refusal.
     * A refusal is what happened; these are what is true now, which is the
     * question an operator opens this window to answer.
     */
    quiet: {
      sessionDisabled: '자동화가 꺼져 있습니다 — 자동화 설정에서 켜야 세션이 돕니다',
      sessionStopped: '정지 상태입니다 — 시작을 눌러야 세션이 돕니다',
      bridgeOffline: '확장이 연결되어 있지 않습니다 — 연결될 때까지 아무것도 돌지 않습니다',
      sessionOutside: (window: string) => `운영 시간 ${window} 밖입니다`,
      sessionOutsideUntil: (window: string, time: string) =>
        `운영 시간 ${window} 밖입니다 — ${time}에 다음 세션이 잡혀 있습니다`,
      sessionWaiting: (time: string, window: string) =>
        `다음 세션 ${time} · 세션 사이 대기 — 운영 시간 ${window} 안입니다`,
      sessionWaitingNoTime: '다음 세션을 기다리는 중입니다',
      collectionRunning: (elapsed: string, rest: number) =>
        `이번 블록 ${elapsed} — 끝나면 휴식 ${rest}분 뒤 다음 블록이 이어받습니다`,
      /** A walk is under way but its run row is not written yet, so there is no elapsed time to give. */
      collectionWalking: '수집이 진행 중입니다 — 이번 블록이 끝나면 휴식에 들어갑니다',
      collectionResting: (time: string) =>
        `다음 블록 ${time} · 블록 사이 휴식 중입니다 — 작업은 그대로 남아 있습니다`,
      collectionOutside: (window: string, time: string) =>
        `활동 시간 ${window} 밖입니다 — ${time}에 다시 이어받습니다`,
      collectionScheduleOff: '예약 수집이 꺼져 있습니다 — 직접 눌러야 한 블록씩 돕니다',
      collectionNoJob: '이어받을 작업이 없습니다 — 수집 현황에서 기간을 골라 시작하세요',
      collectionComplete: '이 기간은 끝까지 옮겼습니다 — 새 기간을 고르면 다시 시작합니다',
      collectionNoNext: '예약이 켜져 있지만 다음 블록이 아직 잡히지 않았습니다',
    },
    /** The period as days, because a page number points elsewhere in an hour. */
    period: {
      walked: (at: string, from: string, to: string) =>
        `${at}까지 내려왔습니다 · 남은 구간 ${from} — ${to}`,
      walkedNone: '아직 한 쪽도 옮기지 않았습니다',
      direction: '왼쪽이 아직 남은 구간, 오른쪽이 옮긴 구간 — 새 글에서 옛 글 순으로 내려갑니다',
      coverage: (percent: number) => `${percent}%`,
    },
    /**
     * Said on the dashboard for as long as it is true, not once after an
     * import. A switched-off automation refuses every session and every forced
     * run, and the refusal only shows up after the operator has already pressed
     * something and waited.
     */
    disabledHeading: '꺼져 있음',
    disabled: (names: string) => `${names} 자동화가 꺼져 있습니다`,
    disabledHow: '시작을 눌러도, 지금 한 번 실행을 눌러도 아무것도 하지 않습니다. 자동화 설정에서 켜세요.',
  },
  status: {
    bridgeConnected: '연결됨',
    bridgeReconnecting: '연결 대기 중',
    bridgeOffline: '끊김',
    /**
     * The extension Chrome runs is not the one this build shipped. Pages are
     * parsed inside the extension, so an old one keeps failing after the app is
     * upgraded, and nothing else on the screen says so. An extension that
     * reports no version predates the check.
     */
    extensionVersionMismatch: (extensionVersion: string, appVersion: string) =>
      `확장 프로그램이 ${extensionVersion}입니다(앱 ${appVersion}). chrome://extensions에서 Whisky Manager를 다시 불러오세요.`,
    extensionVersionUnknown: (appVersion: string) =>
      `확장 프로그램이 앱(${appVersion})보다 이전 버전입니다. chrome://extensions에서 Whisky Manager를 다시 불러오세요.`,
    running: '동작 중',
    stopped: '정지',
    /**
     * The two above name a state, these two name a press. Keeping them apart is
     * the point: a button reading '정지' is read as one that stops something,
     * which is the opposite of what a switch showing its own state means.
     */
    turnOn: '켜기',
    turnOff: '끄기',
    /** The press that landed, in the button's own place, until the snapshot says the session is under way. */
    runOncePending: '실행 중…',
    start: '시작',
    stop: '중지',
    kill: '전면 정지',
    runOnce: '지금 한 번 실행',
  },
  stats: {
    executedToday: '오늘 실행',
    succeededToday: '성공',
    failedToday: '실패',
    awaiting: '승인 대기',
  },
  outcome: {
    heading: '마지막 세션',
    never: '아직 한 번도 실행하지 않았습니다',
    neverWithCurrentConfig: '아직 이번 설정으로 돈 적 없습니다',
    ran: (count: number) => `${count}건 처리했습니다`,
    ranWithFailures: (count: number) => `${count}건 실패했습니다`,
    /**
     * Keyed by `SessionRefusal`. Indexing this with a refusal reason is what
     * type-checks the set: a reason added to the union with no line here is a
     * compile error at the call site in `format.ts`.
     */
    refused: {
      FUTURE_DAY: '아직 오지 않은 날짜입니다',
      NOT_CONFIGURED: '카페와 게시판을 먼저 설정해야 합니다',
      KILLED: '전면 정지 상태입니다. 시작을 눌러야 재개합니다',
      DISABLED: '자동화가 꺼져 있습니다',
      NO_TEMPLATE: '등록된 문구가 없습니다',
      OUTSIDE_ACTIVE_HOURS: '운영 시간대가 아닙니다',
      NOT_LOGGED_IN: '네이버에 로그인되어 있지 않습니다',
      LOGIN_CHECK_FAILED: '로그인 상태를 확인하지 못했습니다',
      STALE_BACKLOG: '오래된 미처리 건이 있어 멈췄습니다. 승인 큐를 확인하세요',
      COLLECT_FAILED: '글 목록을 가져오지 못했습니다',
    },
  },
  progress: {
    heading: '진행 중',
    starting: '세션을 시작하는 중',
    collecting: '가입인사 글을 모으는 중',
    collectingCounted: (pagesRead: number, collected: number) =>
      `가입인사 글을 모으는 중 — ${pagesRead}쪽 ${collected}건`,
    backlog: (position: number, total: number) => `밀린 ${total}건 중 ${position}건째`,
    backlogOn: (position: number, total: number, nickname: string) =>
      `밀린 ${total}건 중 ${position}건째 · ${nickname}님`,
    working: (position: number, total: number) => `${total}건 중 ${position}건째`,
    workingOn: (position: number, total: number, nickname: string) =>
      `${total}건 중 ${position}건째 · ${nickname}님`,
  },
  run: {
    dayLabel: '처리할 날짜',
    dayRun: '이 날짜 처리',
    confirmHeading: '확인이 필요합니다',
    outsideHours: (window: string) => `지금은 운영 시간(${window})이 아닙니다.`,
    chosenDay: (date: string) => `${date} 하루치를 처리합니다.`,
    bypasses: '운영 시간, 시간당 상한, 밀린 작업 브레이크를 넘깁니다. 전면 정지는 그대로 듣습니다.',
    counting: '대상을 세는 중…',
    countFailed: '대상을 세지 못했습니다. 그대로 진행하면 실제 건수만큼 나갑니다.',
    target: '댓글을 달 대상',
    alreadyHandled: '이미 댓글이 달린 글',
    estimate: '예상 소요',
    countUnit: (count: number) => `${count}건`,
    /** While posts are still being resolved, the figure is not yet settled. */
    countWithPending: (count: number, pending: number) => `${count}건 (확인 중 ${pending}건)`,
    minutesUnit: (minutes: number) => `${minutes}분`,
    confirm: '실행',
    cancel: '취소',
  },
  startup: {
    heading: '오늘 환영할 대상',
    count: (count: number) => `${count}명`,
    unavailable: {
      BRIDGE_OFFLINE: '확인하지 못했습니다 (확장 미연결)',
      READ_FAILED: '확인하지 못했습니다 (읽기 실패)',
      NOT_CONFIGURED: '카페와 게시판을 먼저 설정해야 합니다',
    },
  },
  time: {
    justNow: '방금',
    minutesAgo: (count: number) => `${count}분 전`,
    hoursAgo: (count: number) => `${count}시간 전`,
    daysAgo: (count: number) => `${count}일 전`,
    /** Still going, as opposed to the `*Ago` line above, which has finished. */
    minutesInto: (count: number) => `${count}분째`,
    hoursInto: (count: number) => `${count}시간째`,
    hoursMinutesInto: (hours: number, minutes: number) => `${hours}시간 ${minutes}분째`,
    lastSession: (elapsed: string) => `마지막 세션 · ${elapsed}`,
    nextSession: (time: string) => `다음 세션 · ${time}`,
  },
  approvals: {
    heading: '승인 큐',
    empty: '승인을 기다리는 건이 없습니다',
    approve: '승인',
    reject: '거부',
    preview: '나갈 댓글',
    noText: '(문구 없음)',
    post: '글',
    /** Why a press did nothing, in the words of the thing the operator can fix. */
    refused: {
      NO_TEXT: '나갈 댓글이 없어 승인하지 못했습니다. 문구를 고친 뒤 다음 세션을 기다리세요.',
    },
  },
  risk: RISK_LABEL,
  templates: {
    heading: '환영 문구',
    hint: '여러 개를 등록하면 매번 무작위로 하나를 고릅니다. {닉네임}을 쓸 수 있습니다.',
    submitHint: '줄바꿈은 Enter, 등록은 ⌘/Ctrl+Enter 또는 추가 버튼입니다.',
    placeholder: '{닉네임}님 환영합니다',
    add: '추가',
    remove: '삭제',
    empty: '등록된 문구가 없습니다. 최소 하나가 있어야 동작합니다',
  },
  settings: {
    automationHeading: '자동화 설정',
    commonHeading: '카페 · 계정 설정',
    enabled: '자동화 활성화',
    policy: '승인 정책',
    policyAuto: '무승인 전자동',
    policyAutoHint: '확실한 건만 자동으로 처리하고, 위험 신호가 붙으면 건너뜁니다',
    policySemi: '자동 + 예외 승인',
    policySemiHint: '위험 신호가 붙은 건만 승인 큐로 보냅니다',
    policyManual: '전건 승인',
    policyManualHint: '모든 건을 사람이 확인한 뒤 나갑니다',
    board: '감시 게시판',
    boardId: '게시판 ID',
    boardIdHint: '이 기능이 감시할 게시판입니다. 바꾸면 새 게시판의 새 글부터 다시 시작합니다',
    /** The prefix reminder's own section: the one comment it posts and the boards it leaves alone. */
    prefix: {
      commentText: '안내 댓글 문구',
      commentTextHint:
        '말머리 없는 글에 그대로 달립니다. 글쓴이를 부르려면 {닉네임} 또는 {nickname}을 쓸 수 있습니다.',
      nicknameFallback: '닉네임 대신 쓸 말',
      nicknameFallbackHint:
        '닉네임을 읽지 못한 글에 대신 넣을 말입니다. 비워 두면 그 글에는 댓글을 달지 않고 남겨 둡니다.',
      excludedBoards: '제외 게시판 id',
      excludedBoardsHint: '한 줄에 하나. 게시판 주소 menus/ 뒤의 숫자입니다.',
      invalidBoardId: (value: string) => `게시판 id는 숫자여야 합니다: ${value}`,
    },
    cafe: '카페',
    cafeId: '카페 ID',
    cafeUrlName: '카페 주소',
    cafeUrlNameHint: (cafeUrlName: string) => `cafe.naver.com/${cafeUrlName}`,
    operatorAccounts: '운영진 계정',
    operatorAccountsHint: '이 계정 중 누구든 댓글을 달았으면 도구는 손대지 않습니다',
    operatorAccountsPlaceholder: '네이버 계정 ID',
    operatorAccountsAdd: '추가',
    operatorAccountsRemove: '삭제',
    operatorAccountsEmpty: '등록된 운영진 계정이 없습니다',
    pairing: '확장 페어링 토큰',
    pairingHint: '확장 옵션에 이 값을 한 번 붙여넣으면 연결됩니다',
    save: '저장',
  },
  /**
   * Carrying a configuration from the machine it was worked out on to the one
   * that will run it. The wording says out loud what the file does not carry,
   * because an operator who expects the extension to be paired by it would
   * wait for a connection that never comes.
   */
  configTransfer: {
    heading: '설정 파일',
    hint: '개발 기계에서 맞춰 둔 설정을 파일 하나로 옮깁니다. 페어링 토큰과 실행 이력은 이 기계의 것이므로 담기지 않습니다.',
    exportButton: '내보내기',
    importButton: '가져오기',
    saveTitle: '설정 내보내기',
    openTitle: '설정 가져오기',
    fileKind: '설정 파일',
    exported: (path: string) => `${path} 에 저장했습니다`,
    confirmHeading: '확인이 필요합니다',
    confirmBody: '지금 등록된 카페·운영진 계정·승인 정책·게시판·문구·자동화 켜짐 상태가 파일의 내용으로 통째로 바뀝니다. 파일이 켜진 채였다면 그대로 켜집니다. 되돌릴 수 없습니다.',
    confirm: '가져오기',
    cancel: '취소',
    imported: (templateCount: number) =>
      `설정을 가져왔습니다. 문구 ${templateCount}건을 등록했습니다.`,
    /**
     * The file carries the switch, so the sentence after an import has to say
     * which way it landed — one of these two always shows.
     */
    importedEnabled: (count: number) =>
      `자동화 ${count}건이 켜진 채로 들어왔습니다. 확장이 연결되어 있으면 다음 세션부터 댓글이 나갑니다.`,
    importedAllOff: '자동화는 꺼진 채로 들어왔습니다. 자동화 설정에서 켜야 돌기 시작합니다.',
    /**
     * Every reason a file can be turned away, or the build fails. Indexing this
     * with a `BundleProblem` is what type-checks the set — a reason added to
     * the union with no line here does not reach the screen as its own name.
     */
    rejected: {
      NOT_JSON: '설정 파일이 아닙니다. 내용을 읽을 수 없습니다',
      NOT_A_BUNDLE: '이 앱이 만든 설정 파일이 아닙니다',
      UNSUPPORTED_VERSION: '이 버전이 읽을 수 없는 설정 파일입니다. 앱을 최신 버전으로 올리세요',
      NO_CAFE: '카페 ID가 비어 있는 파일입니다. 가져와도 세션이 열리지 않습니다',
    },
  },
  /**
   * The walkthrough an operator meets once, before anything works at all.
   *
   * Keyed by step rather than written out as a list, so the order the renderer
   * walks, the illustration each step carries and this wording are checked
   * against one another by the compiler. A step named in one place and missing
   * from another does not reach the screen half-drawn.
   */
  extensionSetup: {
    /** The sidebar's call to action while no extension has ever paired. */
    connect: '확장 연결하기',
    connectHint: 'Chrome 확장을 아직 연결하지 않았습니다',
    recover: '확장 복구하기',
    recoverHint: '연결이 끊겼습니다. Chrome에서 확장 폴더를 다시 불러오세요',
    heading: 'Chrome 확장 연결',
    subheading: '순서를 먼저 훑어보세요. 확인을 누르면 필요한 것이 한 번에 열립니다.',
    recovery: {
      heading: 'Chrome 확장 복구',
      subheading: '기존 확장 연결을 초기화하고 지금 불러오는 확장으로 교체합니다.',
      confirm: '초기화하고 열기',
      tokenStep: {
        body: '마지막 확인을 누르면 새 토큰이 만들어집니다. 그때 표시되는 토큰을 확장 옵션에 붙여넣고 저장하세요.',
        note: '이전 토큰은 복구를 시작하면 더 이상 사용할 수 없습니다.',
      },
    },
    position: (step: number, total: number) => `${step} / ${total}`,
    steps: {
      folder: {
        title: '확장 폴더는 앱이 만들어 둡니다',
        body: '따로 내려받거나 압축을 풀 것이 없습니다. 확인을 누르면 manifest.json이 들어 있는 폴더가 열립니다.',
        note: 'Chrome은 폴더 위치로 확장을 구분합니다. 옮기거나 이름을 바꾸지 마세요.',
      },
      devMode: {
        title: '개발자 모드를 켭니다',
        body: 'Chrome 주소창에 chrome://extensions 를 붙여넣고 Enter, 오른쪽 위 개발자 모드 스위치를 켭니다.',
        note: '웹스토어를 거치지 않는 설치에 Chrome이 요구하는 절차입니다. 오류가 아닙니다.',
      },
      load: {
        title: '폴더를 불러옵니다',
        body: '왼쪽 위 “압축해제된 확장 프로그램을 로드”를 누르고 열려 있는 확장 폴더를 선택합니다.',
        note: '폴더를 확장 화면 위로 끌어다 놓아도 됩니다.',
      },
      token: {
        title: '페어링 토큰을 붙여넣습니다',
        body: 'Whisky Manager Bridge 카드의 “세부정보” → “확장 프로그램 옵션”을 열고, 토큰을 붙여넣은 뒤 저장합니다.',
        note: '이 컴퓨터의 앱과 확장을 잇는 비밀번호입니다. 다른 사람에게 보내지 마세요.',
      },
      launch: {
        title: '이제 확인을 누르세요',
        body: '확장 폴더가 열리고, chrome://extensions 주소가 복사되고, Chrome이 켜집니다.',
        note: '연결되면 왼쪽 위 상태가 ‘연결됨’으로 바뀝니다.',
      },
    },
    back: '이전',
    next: '다음',
    confirm: '확인',
    close: '닫기',
    copy: '복사',
    copied: '복사했습니다',
    /** Shown after the press, while the operator works in Chrome. */
    done: {
      heading: '열었습니다',
      folder: '확장 폴더',
      token: '페어링 토큰',
      urlCopied: (url: string) =>
        `${url} 주소를 복사했습니다. Chrome 새 탭 주소창에 붙여넣고 Enter를 누르세요.`,
      chromeMissing: 'Chrome을 찾지 못했습니다. Chrome을 직접 실행한 뒤 주소창에 붙여넣으세요.',
      remaining: '개발자 모드를 켜고, 열린 폴더를 불러온 뒤, 위 토큰을 확장 옵션에 붙여넣고 저장하면 끝입니다.',
    },
  },
  /**
   * The tray is the only surface an operator sees when the window is closed,
   * so its wording is part of the same voice rather than something main.ts
   * spells out on its own.
   */
  tray: {
    preparing: '시작하는 중…',
    openWindow: '창 열기',
    startAutomation: '자동화 시작',
    stopAutomation: '자동화 중지',
    kill: '전면 정지 (킬 스위치)',
    openCollectionConfig: '수집 저장소 설정 열기',
    updateReady: (version: string) => `${version}으로 업데이트`,
    updateWaiting: '업데이트 대기 중 (작업이 끝나면 설치)',
    quit: '종료',
  },
  update: {
    downloading: (version: string) => `새 버전 ${version}을 받는 중입니다.`,
    ready: (version: string) => `새 버전 ${version}이 준비되었습니다.`,
    apply: '지금 업데이트',
    waiting: (version: string) => `작업이 끝나면 ${version}으로 업데이트합니다.`,
    waitingUntil: (version: string, nextSessionAt: string) =>
      `작업이 끝나면 ${version}으로 업데이트합니다. 다음 세션 ${nextSessionAt}`,
    cancelWaiting: '기다림 취소',
    applying: '업데이트를 설치하는 중입니다. 앱이 잠시 꺼졌다 다시 켜집니다.',
    handedOver: (version: string) => `${version} 설치 파일을 열었습니다. 설치 마법사를 따라 진행하세요.`,
    failed: {
      CHECK_FAILED: '새 버전을 확인하지 못했습니다. 잠시 뒤 다시 확인합니다.',
      RELEASE_UNUSABLE: '새 버전이 있지만 이 컴퓨터용 설치 파일을 찾지 못했습니다.',
      DOWNLOAD_FAILED: '새 버전을 받지 못했습니다. 잠시 뒤 다시 시도합니다.',
      DIGEST_MISMATCH: '받은 파일이 올라온 파일과 달라 설치하지 않았습니다.',
      MARKER_NOT_WRITTEN: '업데이트 기록을 남기지 못해 설치하지 않았습니다.',
      INSTALLER_UNAVAILABLE: '설치를 시작하지 못했습니다. 앱은 그대로 둡니다.',
      INSTALL_FAILED: '지난 업데이트 설치가 끝나지 않아 이전 버전으로 돌아왔습니다.',
    },
  },
  memberCollection: {
    pageHeading: '회원 현황',
    sharesSchedule: '활동 시간과 읽기 속도는 게시판 수집의 수집 설정을 함께 따릅니다.',
    heading: '회원 목록',
    running: '수집 중',
    idle: '대기',
    never: '아직 회원을 수집한 적이 없습니다',
    start: '회원 수집 시작',
    resume: '이어서 수집',
    stop: '중지',
    stopping: '중지하는 중…',
    force: '활동 시간 무시',
    forceRelease: '활동 시간 지키기',
    forcedOn: '활동 시간을 무시하고 있습니다. 다 옮기면 저절로 풀립니다.',
    memberCount: (count: number) => `저장 회원 ${count.toLocaleString()}명`,
    pagesStored: (pages: number) => `${pages}쪽 저장`,
    progress: (pages: number, totalPages: number, percent: number) =>
      `${pages.toLocaleString()} / ${totalPages.toLocaleString()}쪽 · 약 ${percent}%`,
    completedAt: (time: string) => `완료 ${time}`,
    incomplete: '아직 완료되지 않았습니다',
    toppedUpAt: (time: string) => `마지막 신규 보태기 ${time}`,
    toppedUpNever: '신규 보태기 없음',
    match: (matched: number, authors: number) => `글 작성자 ${authors.toLocaleString()}명 중 ${matched.toLocaleString()}명이 회원표에 있음`,
    refused: MEMBER_START_REFUSED,
    /**
     * Why the most recent run stopped. Normal codes (budget spent, aborted) are
     * worded as progress, not failure. Unknown codes show the code itself so the
     * operator has something actionable to report.
     */
    stopReason: {
      MEMBER_PAGE_FORBIDDEN: '회원 관리 페이지에 접근할 권한이 없습니다.',
      MEMBER_PAGE_NETWORK_ERROR: '회원 목록을 불러오는 중 네트워크 오류가 발생했습니다.',
      MEMBER_PAGE_HTTP_ERROR: '회원 목록 요청이 HTTP 오류로 끝났습니다.',
      MEMBER_PAGE_INVALID_JSON: '회원 목록 응답이 올바른 JSON이 아닙니다.',
      MEMBER_PAGE_PARSE_ERROR: '회원 목록 응답 파싱에 실패했습니다.',
      MEMBER_PAGE_BAD_REQUEST: '회원 목록 요청이 거부되었습니다.',
      MEMBER_PAGE_SILENT_FALLBACK: '회원 목록 요청이 예상치 않은 응답을 반환했습니다.',
      MEMBER_PAGE_DATE_ORDER: '회원 날짜 순서가 예상과 다릅니다.',
      MEMBER_PAGE_REPEATED: '같은 페이지가 반복되어 수집을 중단했습니다.',
      MEMBER_PAGE_EMPTY: '회원 목록 페이지가 비어 있습니다.',
      MEMBER_ANCHOR_RELOCATION_FAILED: '기준 회원을 찾지 못해 수집을 중단했습니다.',
      MEMBER_RESUME_SCAN_PAGE_LIMIT: '이어받기 스캔 한도를 초과했습니다.',
      MEMBER_COLLECTION_FAILURE: '수집 중 오류가 발생했습니다.',
      PAGE_BUDGET_SPENT: '오늘 할당된 페이지를 모두 읽었습니다.',
      ABORTED: '수집이 요청에 따라 중단되었습니다.',
      CAS_CONFLICT_REPOSITION_REQUIRED: '동시 수정 충돌이 발생했습니다. 다음 실행에서 위치를 재조정하고 이어서 진행합니다.',
    } as Record<string, string>,
    stopReasonFallback: (code: string) => `수집이 중단되었습니다 (${code}).`,
  },
  joinPattern: {
    pageHeading: 'AI 가입체크',
    heading: '가입 문구 후보',
    why: '최근 30일 가입자의 가입 답변을 읽어 AI 가입 패턴과 일치하는 회원을 찾습니다. 찾아서 목록으로 만들 뿐, 회원에게 어떤 조치도 하지 않습니다.',
    search: '후보 찾기',
    searching: '가입자를 읽는 중…',
    export: 'CSV로 저장',
    saved: (path: string) => `${path}에 저장했습니다.`,
    identityRequired: '회원 개인정보를 읽으려면 네이버 본인 인증이 먼저 필요합니다. 브라우저에서 인증을 마친 뒤 후보 찾기를 다시 눌러 주세요.',
    openIdentity: '브라우저에서 인증하기',
    identityOpened: '브라우저에 카페 스튜디오를 열었습니다. 확인을 눌러 인증을 마쳐 주세요.',
    extensionOffline: '브라우저 확장이 연결되어 있지 않습니다.',
    failed: (code: string) => `가입자를 끝까지 읽지 못해 결과를 내지 않았습니다 (${code}).`,
    summary: (from: string, to: string, scanned: number, found: number) =>
      `${from} ~ ${to} 가입자 ${scanned.toLocaleString('ko-KR')}명 중 ${found.toLocaleString('ko-KR')}명이 패턴과 일치합니다.`,
    empty: '패턴과 일치하는 회원이 없습니다.',
    columns: ['가입일시', '닉네임', '멤버태그', '1번 답', '2·3번 답', '글/댓글', '상태'] as const,
    stopped: '활동정지',
    csvHeader: ['가입일시', '닉네임', '멤버태그', '아이디', '등급', 'Q1', 'Q2', 'Q3', '방문', '게시글', '댓글', '상태', 'memberKey'],
    saveTitle: '후보 목록 저장',
    fileKind: 'CSV 파일',
    fileName: '가입문구-후보.csv',
  },
  attendance: {
    pageHeading: '개근 기록',
    why: 'Member of the Month 게시판의 댓글·게시글·방문 개근 글 가운데 2025년 1월 이후에 올라온 글에서 닉네임과 기간을 읽어 저장합니다. 글과 회원에게는 어떤 조치도 하지 않습니다.',
    start: '수집 시작',
    stop: '중지',
    lastRead: (when: string) => `마지막 수집 ${when} (KST)`,
    neverRead: '아직 수집한 적이 없습니다.',
    kind: { comment: '댓글', post: '게시글', visit: '방문' },
    columns: { kind: '종류', rounds: '회차', awards: '달성 건수', earliest: '가장 이른 기간', latest: '가장 최근 기간' },
    period: (startDay: string, endDay: string) => `${startDay} ~ ${endDay}`,
    noPeriod: '-',
    listing: (page: number) => `목록 ${page}쪽을 읽는 중`,
    reading: (read: number, total: number) => `글 ${read} / ${total}`,
    done: (total: number) => `수집을 마쳤습니다. 새로 읽은 글 ${total}건.`,
    stopped: '수집을 중지했습니다. 다시 시작하면 남은 글부터 읽습니다.',
    failed: (code: string) => `수집이 멈췄습니다 (${code}). 다시 시작하면 남은 글부터 읽습니다.`,
    notStarted: {
      ALREADY_RUNNING: '이미 수집 중입니다.',
      EXTENSION_OFFLINE: '확장 프로그램이 연결되어 있지 않습니다.',
      DATABASE_DISABLED: '수집 DB가 설정되어 있지 않습니다.',
      COLLECTION_BUSY: '다른 수집이 진행 중입니다. 끝난 뒤 다시 시작해 주세요.',
    },
    refusedHeading: (count: number) => `읽지 못한 글 ${count}건`,
    refusedRule: {
      PERIOD_UNREADABLE: '기간을 읽지 못함',
      ARTICLE_ABSENT: '글이 삭제되었거나 읽을 수 없음',
      NO_CLOSING_PHRASE: '끝맺는 문구가 없음',
      NO_WINNERS: '닉네임이 없음',
      EMPTY_NICKNAME: '빈 닉네임이 있음',
    },
    unknownRule: (rule: string) => rule,
  },
  memberResync: {
    heading: '전체 재확인',
    why: '스태프가 바꾼 등급·닉네임을 반영하려고 회원 목록 전체를 다시 읽습니다. 매월 1~3일에 최근 일주일 안에 끝낸 재확인이 없으면 자동으로 시작합니다. 신규 보태기는 이와 따로 매일 돕니다.',
    notYet: '첫 전체 수집이 끝나야 다시 확인할 수 있습니다.',
    inProgress: '재확인 중',
    idle: '대기',
    startedAt: (time: string) => `${time} 시작`,
    completedAt: (time: string) => `마지막 재확인 완료 ${time}`,
    never: '아직 전체 재확인을 한 적이 없습니다',
    nextDue: (day: string) => `다음 자동 재확인 ${day}`,
    nextDueNow: '다음 작업 블록에서 자동으로 시작합니다',
    off: '자동 재확인 꺼짐',
    scheduleOff: '예약 수집이 꺼져 있어 자동으로 시작하지 않습니다',
    auto: '매월 초(1~3일) 자동 재확인',
    start: '지금 전체 다시 확인',
    resume: '이어서 확인',
    /** The member walk's words, except where "the job" means something else here. */
    refused: {
      ...MEMBER_START_REFUSED,
      NO_JOB: '첫 전체 수집이 끝난 뒤에 다시 확인할 수 있습니다.',
      JOB_FINISHED: '이번 재확인은 이미 끝났습니다.',
    },
  },
  boardSearch: {
    /** A running block: pages it has asked for of its budget, and the query in hand. */
    progress: (requested: number, max: number, query: string) =>
      `이번 차례 ${requested.toLocaleString('ko-KR')} / ${max.toLocaleString('ko-KR')}쪽 · '${query}'`,
    summary: (done: number, total: number, inserted: number, current: string | null) =>
      `검색어 ${done} / ${total} · 새 글 ${inserted.toLocaleString('ko-KR')}건${current === null ? '' : ` · 다음 '${current}'`}`,
    coverage: (span: number, missing: number, ratio: number, remaining: number) =>
      `빈 구간 id ${span.toLocaleString('ko-KR')}개 중 비어 있는 것 ${missing.toLocaleString('ko-KR')}개. 기준선 ${(ratio * 100).toFixed(1)}%(삭제·비수집 게시판)를 빼면 아직 못 거둔 글 약 ${remaining.toLocaleString('ko-KR')}건`,
    /** The coverage in the one figure a newcomer acts on; the full sum stays under 자세히. */
    remaining: (count: number) => `아직 못 거둔 글 약 ${count.toLocaleString('ko-KR')}건`,
    window: (board: string, from: string, to: string) => `${board} · ${from} ~ ${to}`,
    columns: { order: '순서', query: '검색어', state: '상태', page: '쪽', inserted: '새 글', total: '결과 수' },
    /** `belowProbeYield`: its pages stopped bringing in a new post each; the id probe reads the rest for less. */
    states: { done: '완료', belowProbeYield: '새 글이 줄어 중단 · 나머지는 글 번호로', walking: '진행', waiting: '대기', failed: '실패' },
    /**
     * A failed row carries when its run ended (`at` is `MM-DD HH:MM` KST): the
     * operator reads it against the build they are running, and a failure with
     * no time cannot be told from one the old build left.
     */
    failedAt: (at: string) => `실패 ${at}`,
    failedWith: (at: string, stopReason: string) => `실패 ${at} · ${stopReason}`,
    /** A block that ended before any run row could say why; `at` is `MM-DD HH:MM` KST. */
    blockFailed: TURN_FAILED_LINE,
    totalAtLeast: (count: number) => `${count.toLocaleString('ko-KR')}+`,
    /** A query walked on in a narrower window: its page there, and the day that window ends (`MM-DD`). */
    pageInSegment: (page: string, monthDay: string) => `${page} · ~${monthDay}`,
  },
  articleProbe: {
    /** The gap's first and last day, both `YYYY-MM-DD` KST. */
    window: (firstDay: string, lastDay: string) => `${firstDay} ~ ${lastDay} 사이의 빈 글 번호`,
    /** What a glance wants of the job; the breakdown below it waits under 자세히. */
    headline: (probed: number, total: number, stored: number) =>
      `확인 ${probed.toLocaleString('ko-KR')} / ${total.toLocaleString('ko-KR')} · 저장 ${stored.toLocaleString('ko-KR')}건`,
    /** `other`: live posts not stored — on a board this app does not collect, or notices. */
    breakdown: (deleted: number, unreadable: number, other: number) =>
      `삭제 ${deleted.toLocaleString('ko-KR')} · 읽기 불가 ${unreadable.toLocaleString('ko-KR')}${other === 0 ? '' : ` · 기타(다른 게시판·공지) ${other.toLocaleString('ko-KR')}`}`,
    /** A running block: ids it has asked for of its budget. */
    progress: (requested: number, max: number) => `이번 차례 ${requested.toLocaleString('ko-KR')} / ${max.toLocaleString('ko-KR')}건`,
    /** The newest block's run failed; `at` is `MM-DD HH:MM` KST. */
    runFailed: (at: string, stopReason: string) => `${at} 차례가 멈췄습니다 · ${stopReason}`,
    /** A block that ended before any run row could say why; `at` is `MM-DD HH:MM` KST. */
    blockFailed: TURN_FAILED_LINE,
  },
  /**
   * What a search or probe failure code means, for the rows that print one.
   * The code and its detail stay beside the sentence, because the code is what
   * the operator reports; a code not written here shows as itself.
   */
  collectionStopReason: {
    BOARD_SEARCH_PARSE_ERROR: '검색 결과 응답을 해석하지 못했습니다',
    BOARD_SEARCH_INVALID_JSON: '검색 결과 응답이 올바른 JSON이 아닙니다',
    BOARD_SEARCH_HTTP_ERROR: '검색 요청이 HTTP 오류로 끝났습니다',
    BOARD_SEARCH_NETWORK_ERROR: '검색 요청 중 네트워크 오류가 발생했습니다',
    BOARD_SEARCH_BAD_REQUEST: '검색 요청이 거부되었습니다',
    BOARD_SEARCH_UNEXPECTED_REPLY: '확장이 검색 요청에 예상치 않은 응답을 보냈습니다',
    BOARD_SEARCH_WRONG_BOARD: '검색 결과에 다른 게시판의 글이 섞여 있습니다',
    BOARD_SEARCH_OUT_OF_WINDOW: '검색 결과에 기간 밖의 글이 있습니다',
    BOARD_SEARCH_OUT_OF_ORDER: '검색 결과의 글 순서가 예상과 다릅니다',
    BOARD_SEARCH_SEGMENT_EMPTY: '좁힌 구간의 검색 결과가 비어 있습니다',
    BOARD_SEARCH_CAP_UNCLEAR: '검색 결과 수의 상한을 판단하지 못했습니다',
    ARTICLE_PARSE_ERROR: '글 응답을 해석하지 못했습니다',
    ARTICLE_INVALID_JSON: '글 응답이 올바른 JSON이 아닙니다',
    ARTICLE_HTTP_ERROR: '글 요청이 HTTP 오류로 끝났습니다',
    ARTICLE_NETWORK_ERROR: '글 요청 중 네트워크 오류가 발생했습니다',
    ARTICLE_BAD_REQUEST: '글 요청이 거부되었습니다',
    ARTICLE_UNEXPECTED_REPLY: '확장이 글 요청에 예상치 않은 응답을 보냈습니다',
    ARTICLE_PROBE_UNKNOWN_ANSWER: '글 번호 확인 응답을 판단하지 못했습니다',
    NOT_LOGGED_IN: '네이버에 로그인되어 있지 않습니다',
    EXTENSION_FAILURE: '확장에서 오류가 발생했습니다',
    COLLECTION_FAILURE: '수집 중 오류가 발생했습니다',
  } as Record<string, string>,
  /** `${meaning} (${stopReason})`: the sentence, then the code and detail the operator reports. */
  collectionStopReasonWith: (meaning: string, stopReason: string) => `${meaning} (${stopReason})`,
} as const

/**
 * What an automation may call itself. The catalogue names one of these rather
 * than carrying its own label, so every word the operator reads still lives in
 * this file — and an automation whose name was never written here cannot compile.
 */
export type AutomationLabelKey = keyof typeof TEXT.automation

/**
 * The steps of the extension walkthrough. Exported so the renderer's ordering
 * and its illustrations are indexed by the same names this file spells, rather
 * than by a second list that can quietly fall out of step with it.
 */
export type ExtensionSetupStepKey = keyof typeof TEXT.extensionSetup.steps
