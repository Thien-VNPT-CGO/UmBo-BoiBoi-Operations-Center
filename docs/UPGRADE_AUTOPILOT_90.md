# Đề xuất nâng cấp — Autopilot 90

**Mục tiêu:** AI tự động hóa 90% khối lượng công việc; con người chỉ thực hiện các bước xét duyệt; sau khi duyệt, AI tự chạy tiếp toàn bộ các bước còn lại mà không cần bấm thêm nút nào.

Tài liệu này đối chiếu yêu cầu với bản dựng hiện tại (`apps/web`), đề xuất kiến trúc, mô hình dữ liệu, giao diện và lộ trình nâng cấp. Mọi số liệu vẫn là **MOCK/SANDBOX** cho tới khi có backend thật.

---

## 0. Tóm tắt điều hành

Bản dựng hiện tại đã có nền tảng đúng hướng:

- **M13 Trung tâm xét duyệt** đã có hàng chờ, bằng chứng, chuỗi duyệt nhiều cấp, SLA, audit và cơ chế “duyệt xong tự chạy tiếp”.
- **M25 Trình dựng quy trình** đã có định nghĩa quy trình, node AI/duyệt/API/thông báo, chạy thử, phiên bản.
- **M12 Trung tâm AI** đã có tác nhân, ngân sách, hàng đợi, guardrail, công tắc dừng.
- **M07 Notification**, **M10 IAM/RBAC**, **M15 audit** đã có nền tảng thông báo, phân quyền và nhật ký.

Tuy nhiên, để đạt đúng mục tiêu “AI 90% + người chỉ duyệt + không bấm nút”, hệ thống còn **5 khoảng trống lớn**:

| # | Khoảng trống | Hệ quả |
| --- | --- | --- |
| 1 | Chưa có **Orchestrator** tự chạy từng bước | AI chỉ mô phỏng sự kiện; workflow không tự tiến |
| 2 | Chưa có **màn hình điều phối** “AI đang ở bước nào / bước nào chờ duyệt” | Người vận hành phải mở nhiều module, khó theo dõi |
| 3 | Auto-resume đang phụ thuộc **nút bấm trên trang duyệt** | Duyệt từ thông báo/kênh khác thì quy trình treo |
| 4 | Chưa **đo tỷ lệ tự động hóa** theo tác vụ | Không biết có thật sự đạt 90% hay không |
| 5 | Chưa **cưỡng chế human-only approval** ở tầng domain | AI/service account về lý thuyết vẫn có thể duyệt nếu gọi sai API |

**Đề xuất cốt lõi:** bổ sung một lớp **Autopilot 90** gồm:

1. **Process Orchestrator** — máy trạng thái bền, tự chạy từng bước, dừng đúng tại cổng duyệt, tự tiếp tục khi có quyết định.
2. **Approval Gate** — cổng duyệt là first-class, chỉ con người, có MFA, maker–checker, four-eyes, SLA, leo thang.
3. **M30 Autopilot Control Tower** — màn hình duy nhất hiển thị realtime: AI đang làm gì, bước nào xong, bước nào chờ duyệt, bước nào sẽ chạy tiếp, ETA, chi phí, ngoại lệ.
4. **Automation Metrics** — đo 90% theo khối lượng tác vụ, tách riêng thời gian chờ duyệt.
5. **Step Timeline dùng chung** — mọi module đều thấy cùng một dòng thời gian bước, cùng một nguồn sự thật.

Kết quả kỳ vọng:

- 90% tác vụ do AI/hệ thống thực hiện.
- 100% quyết định duyệt do con người.
- Sau duyệt: AI tự chạy tiếp trong **≤ 2 giây**, không có nút “Thực thi” thứ hai.
- Người chỉ cần **một hành động duy nhất**: đưa ra quyết định duyệt (trên web hoặc trả lời tin nhắn).

---

## 1. Đối chiếu yêu cầu với hiện trạng

### 1.1 Bảng đối chiếu

| Yêu cầu của bạn | Hiện trạng | Đánh giá | Cần nâng cấp |
| --- | --- | --- | --- |
| AI tự động hóa 90% | Có workflow, AI agent, mô phỏng sự kiện | Mới là mô phỏng rời rạc | Orchestrator + đo lường |
| Chỉ con người xét duyệt | UI chặn tự duyệt, RBAC theo cấp L1–L3 | Đúng hướng nhưng chưa đủ chặt | Domain enforcement + four-eyes |
| Cấu trúc, quy trình rõ ràng | Có `WorkflowDef`, `WorkflowRun`, canvas | Tốt nhưng thiếu actor/step kind | Process model mới |
| Hiển thị AI đang ở bước nào | Có `currentStep` dạng text | Quá sơ lược | Step Timeline realtime |
| Hiển thị bước chờ duyệt | Có trạng thái `WAITING_APPROVAL` | Chưa nổi bật, chưa có “sau duyệt sẽ làm gì” | Approval Gate panel |
| Duyệt xong AI tự chạy tiếp | `Approvals.tsx` dùng `setTimeout` 1,5 giây | Chỉ chạy khi bấm trên trang duyệt | Event-driven auto-resume |
| Không bấm nút nào | Vẫn phải bấm “Duyệt & tự chạy tiếp” | Đúng bản chất duyệt, nhưng còn nhiều nút vận hành khác | Tách “duyệt” khỏi “thao tác” |
| Audit đầy đủ | Có audit cấp hành động | Thiếu audit cấp bước | Step event log |

### 1.2 Những gì đã có (giữ nguyên, tận dụng)

- **RBAC mạnh:** `apps/web/src/lib/rbac.ts` có 13 vai trò, quyền chi tiết, cấp duyệt tối đa L1–L3, phạm vi dòng.
- **Maker–checker:** `Approvals.tsx` chặn người đề xuất tự duyệt; `DECIDE_APPROVAL` lưu người quyết định, thời điểm, lý do.
- **Bằng chứng & toàn vẹn:** `Approval` có `policyVersion`, `snapshotHash`, `evidence`, `impact`, `workflowRunId`.
- **Workflow definition:** `workflowDefs` có 7 quy trình thật cho đơn hàng, giao hàng, hội thoại, chuỗi lạnh, hoàn tiền, mua hàng, sao lưu.
- **Run monitor:** `Workflows.tsx` đã có danh sách run, từng bước, chi phí, retry, correlation ID.
- **AI guardrail:** `AICenter.tsx` có tool allowlist, budget, kill switch, eval, prompt pinning.
- **Thông báo đa kênh:** `M07` có inbox-first, Telegram/Zalo/Email fallback, routing P0–P3.
- **Audit & môi trường:** nhãn `MOCK/SANDBOX/LIVE`, audit actor/action/object/result/IP.

### 1.3 Khoảng trống cụ thể (có dẫn chứng mã nguồn)

#### (a) Workflow không tự tiến

`apps/web/src/store/AppStore.tsx` — `SIM_TICK` chỉ sinh đơn, cập nhật vận đơn, cảnh báo chuỗi lạnh, sao lưu. Không có nhánh nào cập nhật `state.runs` theo thời gian. Vì vậy một run `RUNNING` sẽ đứng yên mãi cho tới khi có thao tác khác.

#### (b) Auto-resume phụ thuộc giao diện

`apps/web/src/pages/Approvals.tsx`:

```ts
dispatch({ type: "DECIDE_APPROVAL", ... });
if (decision === "APPROVED") {
  window.setTimeout(() => {
    dispatch({ type: "EXECUTE_APPROVAL", id });
  }, 1500);
}
```

Nếu người duyệt quyết định từ thông báo Telegram, từ email, từ mobile push hoặc từ một màn hình khác, `EXECUTE_APPROVAL` không được gọi. Run nằm ở `READY_TO_RESUME` và treo.

#### (c) Bước chưa có “ai làm”

`WorkflowStepRun` trong `apps/web/src/lib/types.ts` chỉ có:

```ts
state: "DONE" | "ACTIVE" | "WAITING" | "FAILED" | "SKIPPED";
tool?: string;
note?: string;
```

Thiếu: `actorType` (AI/người/hệ thống), `kind` (AI/API/duyệt/chờ), `startedAt/endedAt` thực, `confidence`, `inputHash`, `outputRef`, `idempotencyKey`, `approvalId`, `compensation`.

#### (d) Cổng duyệt bị xếp vào “nhánh ngoại lệ”

Trong `apps/web/src/data/workflows.ts`, các node duyệt được khai báo `lane: "alt"`:

```ts
n("a1", "approval", "Duyệt ngoại lệ", "M13 · L3 nếu vượt chính sách", { lane: "alt", risk: "L3" }),
```

Điều này đúng cho “duyệt ngoại lệ”, nhưng với yêu cầu “bước xét duyệt chỉ có con người”, cổng duyệt phải là **node first-class trên luồng chính**, có trạng thái, SLA, người duyệt, và hiển thị nổi bật.

#### (e) Hàng chờ “Chờ tôi duyệt” chưa lọc theo thẩm quyền

`Approvals.tsx` lấy toàn bộ `status === "PENDING"` cho tab “Chờ tôi duyệt”. Người dùng có thể thấy hồ sơ vượt cấp hoặc không thuộc vai trò của mình, gây nhiễu và làm sai KPI “chờ tôi duyệt”.

#### (f) Chưa đo automation

`Dashboard.tsx` chỉ hiển thị số quy trình đang chạy. Không có:

- tỷ lệ bước do AI thực hiện,
- tỷ lệ run không cần người,
- số phút người tiết kiệm,
- thời gian chờ duyệt trung bình,
- tỷ lệ làm lại do AI sai.

#### (g) Chưa cưỡng chế human-only ở tầng domain

Hiện chỉ chặn ở UI (`Approvals.tsx`) và RBAC. Chưa có quy tắc: “actor phải là người thật, đã MFA, không phải service account, không phải workflow-engine”. Trong hệ thật, đây là lỗ hổng nghiêm trọng.

---

## 2. Mục tiêu & nguyên tắc thiết kế

### 2.1 Định nghĩa “AI tự động hóa 90%”

Không nên đo bằng “số bước có AI” vì có thể đếm ảo. Đề xuất đo theo **khối lượng tác vụ**:

```
Automation coverage (%) =
  Số tác vụ hoàn thành bởi AI/Hệ thống
  ─────────────────────────────────────── × 100
  Tổng tác vụ hoàn thành (KHÔNG gồm cổng duyệt)
```

Trong đó:

- **Tác vụ** là một đơn vị công việc có input/output rõ ràng (một đơn hàng, một hồ sơ hoàn tiền, một lô hàng, một hội thoại, một PO…).
- **Cổng duyệt** được đo riêng: số quyết định, thời gian chờ, tỷ lệ duyệt/từ chối, không trộn vào automation.
- **Straight-through processing (STP):** tỷ lệ run hoàn tất mà **không có bất kỳ điểm chạm người nào**.
- **Human touch minutes:** số phút người thực sự thao tác trên mỗi run.

Mục tiêu đề xuất:

| Chỉ số | Mục tiêu | Ghi chú |
| --- | --- | --- |
| Automation coverage toàn hệ | ≥ 90% | theo khối lượng tác vụ |
| STP toàn hệ | ≥ 80% | run không cần người |
| Human touch / run | ≤ 1,5 phút | chỉ còn duyệt |
| Thời gian chờ duyệt trung bình | ≤ 30 phút | trong giờ làm việc |
| Tỷ lệ làm lại do AI | ≤ 2% | có audit mẫu |
| Tỷ lệ can thiệp khẩn cấp | ≤ 1% | kill switch/override |

**Lưu ý:** 90% là mục tiêu theo **tổng thể có trọng số**, không phải mọi quy trình đều 90%. Tài chính/QA có thể thấp hơn; bán hàng/kho có thể cao hơn. Nếu tuyên bố “mọi quy trình 90%” sẽ là số liệu ảo.

### 2.2 Định nghĩa “chỉ con người duyệt”

- Mọi node `approval` **bắt buộc** có quyết định của người thật.
- AI được phép **chuẩn bị hồ sơ, tổng hợp bằng chứng, đề xuất**, nhưng **không được ghi quyết định**.
- Service account, workflow engine, tác nhân AI **không có quyền** gọi API quyết định duyệt.
- Quyết định phải có: danh tính người, vai trò, cấp duyệt, MFA, thời điểm, lý do (nếu từ chối), hash ảnh chụp hồ sơ.
- Maker–checker: người đề xuất ≠ người duyệt.
- Four-eyes cho L3: tối thiểu 2 người khác nhau ở 2 bước.
- Không có “auto-approve”, “duyệt thay”, “AI duyệt hộ”.

### 2.3 Định nghĩa “không cần bấm nút”

Cần phân biệt rõ:

| Loại thao tác | Ai làm | Có giữ không |
| --- | --- | --- |
| Quyết định duyệt | Con người | **Bắt buộc giữ** (bản chất của duyệt) |
| Chạy bước tiếp theo sau duyệt | Hệ thống | **Tự động 100%** |
| Tạo đơn, giữ kho, book ship, gửi thông báo | AI/API | **Tự động 100%** |
| Retry, compensation, escalation | Hệ thống | **Tự động 100%** |
| Đổi trạng thái module, publish workflow | Người có quyền | Chỉ dùng khi bảo trì/khẩn cấp, không nằm trong luồng thường ngày |

Nói cách khác: **con người chỉ cần đưa ra quyết định duyệt; mọi thứ sau đó là tự động.** Bản thân việc duyệt vẫn là một hành động của người — có thể là bấm “Duyệt”, hoặc trả lời “DUYỆT AP-2611-001” trên Telegram/Zalo/Email. Không thể loại bỏ quyết định của người mà vẫn gọi là “con người duyệt”.

---

## 3. Kiến trúc đề xuất — Autopilot 90

### 3.1 Sơ đồ lớp

```
┌─────────────────────────────────────────────────────────────────────┐
│  Nguồn sự kiện                                                      │
│  Haravan · Website · Chat · GHN/GHTK · Sensor · POS · Lịch · Webhook │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ domain events
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Event Bus (outbox + stream)                                        │
│  order.created · chat.message · shipment.failed · approval.decided  │
└───────────────────────────────┬─────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Process Orchestrator (durable state machine)                       │
│  - chạy tuần tự từng bước                                           │
│  - idempotency, retry, timeout, compensation                        │
│  - dừng tại Approval Gate, chờ sự kiện approval.decided             │
│  - watchdog quét READY_TO_RESUME                                    │
└───────────────┬───────────────────────────────┬─────────────────────┘
                │ AI/API step                   │ approval step
                ▼                               ▼
┌───────────────────────────────┐   ┌─────────────────────────────────┐
│  AI Step Executor             │   │  Approval Service               │
│  - agent registry             │   │  - chỉ actor HUMAN              │
│  - tool allowlist             │   │  - MFA step-up                  │
│  - structured output          │   │  - RBAC + cấp L1–L3             │
│  - confidence + evidence      │   │  - maker–checker + four-eyes    │
│  - budget + guardrail         │   │  - SLA + escalation             │
└───────────────┬───────────────┘   └───────────────┬─────────────────┘
                │ tool calls                        │ decision
                ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Domain APIs / Tool Gateway                                         │
│  orders · inventory · shipping · finance · QA · notifications       │
└───────────────────────────────┬─────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Control Tower M30 · Step Timeline · Metrics · Audit · Alerts       │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 Thành phần

| Thành phần | Trách nhiệm | Công nghệ gợi ý |
| --- | --- | --- |
| Event Bus | Phát/nhận sự kiện nghiệp vụ, chống mất sự kiện | Postgres outbox + Redis Streams/BullMQ; Kafka khi lớn |
| Process Orchestrator | Chạy bền, retry, timer, compensation | Temporal (code-first) hoặc Camunda 8/Zeebe (BPMN) |
| AI Step Executor | Gọi agent, kiểm guardrail, lưu bằng chứng | LangGraph/Agents SDK + tool gateway |
| Approval Service | Cổng duyệt human-only, MFA, SLA | Dịch vụ riêng, DB riêng, audit append-only |
| Control Tower M30 | Hiển thị realtime, drill-down | React + SSE/WebSocket |
| Metrics | Tính automation, STP, human touch | Bảng daily aggregate + materialized view |
| Audit | Nhật ký bất biến cấp bước | Append-only + hash chain |

### 3.3 Vòng đời một lượt chạy

```
QUEUED
  → RUNNING
      → AI_STEP (AI)
      → API_STEP (hệ thống)
      → CONDITION (hệ thống)
      → APPROVAL_GATE (chờ người)
          → APPROVED → READY_TO_RESUME → RUNNING
          → REJECTED → REJECTED / COMPENSATION_REQUIRED
          → NEED_INFO → WAITING_DATA → (dữ liệu về) → READY_TO_RESUME
      → NOTIFICATION (hệ thống)
      → SUCCEEDED
```

Các trạng thái lỗi:

- `RETRY_SCHEDULED`: lỗi tạm thời, có backoff.
- `WAITING_EXTERNAL`: chờ webhook/đối tác.
- `FAILED`: lỗi không retry được.
- `DEAD_LETTER`: quá số lần thử, cần người xử lý **ngoại lệ** (không phải duyệt nghiệp vụ).
- `COMPENSATION_REQUIRED`: đã có tác dụng phụ, cần hoàn tác.

---

## 4. Mô hình dữ liệu mới

### 4.1 ProcessRun & ProcessStep

```ts
export type ActorType = "AI" | "HUMAN" | "SYSTEM";

export type StepKind =
  | "trigger"
  | "ai"
  | "api"
  | "condition"
  | "approval"
  | "wait"
  | "notification"
  | "humanTask"
  | "end";

export type StepState =
  | "PENDING"
  | "RUNNING"
  | "DONE"
  | "WAITING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "FAILED"
  | "RETRYING"
  | "SKIPPED"
  | "COMPENSATED";

export interface ProcessStep {
  id: string;
  runId: string;
  index: number;
  kind: StepKind;
  actorType: ActorType;
  actorName: string;
  label: string;
  detail: string;

  state: StepState;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;

  // Liên kết duyệt
  approvalId?: string;
  approvalLevel?: "L1" | "L2" | "L3";
  approverRole?: string;
  approverName?: string;

  // Bằng chứng AI
  confidence?: number;
  model?: string;
  promptVersion?: string;
  tool?: string;
  cost?: number;
  inputHash?: string;
  outputRef?: string;
  evidence?: { label: string; value: string; kind: "doc" | "data" | "link" }[];

  // An toàn
  guardrailChecks?: { name: string; pass: boolean; note?: string }[];
  idempotencyKey?: string;
  compensation?: string;
  note?: string;
}

export interface ProcessRun {
  id: string;
  processCode: string;        // WF-05
  processName: string;        // Hoàn tiền người tạo – người duyệt
  module: string;             // M09
  subject: string;            // UMB-2611-1004 · 1.250.000₫
  correlationId: string;

  state: WorkflowState;
  currentStepId?: string;
  progressPct: number;        // 0–100
  automationPct: number;      // % bước AI/hệ thống đã hoàn thành

  startedAt: string;
  updatedAt: string;
  etaAt?: string;

  steps: ProcessStep[];
  approvalId?: string;
  waitingReason?: string;
  nextAction?: string;

  humanTouchMinutes: number;
  aiCost: number;
  retries: number;
  owner: string;
}
```

### 4.2 ApprovalGate (mở rộng từ `Approval`)

```ts
export interface ApprovalGate {
  id: string;
  runId: string;
  stepId: string;
  level: "L1" | "L2" | "L3";
  requiredRole: string;
  requiredPermission: "approvals.decide";
  requiredMfa: boolean;

  objectRef: string;
  summary: string;
  rationale: string;
  evidence: Evidence[];
  impact: string;
  policyVersion: string;
  snapshotHash: string;

  // Điều kiện
  amount?: number;
  risk: "Thấp" | "Trung bình" | "Cao" | "Nghiêm trọng";
  makerId: string;            // người đề xuất
  checkerIds: string[];       // người đã duyệt
  fourEyes: boolean;

  // SLA
  createdAt: string;
  dueAt: string;
  escalateAt: string;
  escalateToRole?: string;

  // Quyết định
  status: "PENDING" | "APPROVED" | "REJECTED" | "NEED_INFO" | "EXPIRED";
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  conditions?: string[];      // duyệt có điều kiện

  // Sau duyệt
  resumeToken: string;        // token một lần để orchestrator resume
  nextStepsPreview: string[]; // “sau khi duyệt sẽ làm gì”
}
```

### 4.3 StepEvent & Audit

Mỗi bước phát ra sự kiện bất biến:

```ts
export interface StepEvent {
  id: string;
  runId: string;
  stepId: string;
  at: string;
  type:
    | "step.started"
    | "step.succeeded"
    | "step.failed"
    | "step.retry_scheduled"
    | "approval.requested"
    | "approval.decided"
    | "run.resumed"
    | "run.succeeded"
    | "run.compensated";
  actorType: ActorType;
  actorName: string;
  payloadHash: string;
  note?: string;
}
```

Audit cấp bước giúp trả lời chính xác: “AI đã làm gì, lúc nào, với dữ liệu nào, tốn bao nhiêu, ai duyệt, sau duyệt chạy bước nào”.

### 4.4 Metrics

```ts
export interface AutomationMetricDaily {
  date: string;
  processCode: string;
  tasksTotal: number;
  tasksAutomated: number;
  tasksHuman: number;
  runsTotal: number;
  runsStraightThrough: number;
  humanTouchMinutes: number;
  approvalWaitMinutes: number;
  approvalCount: number;
  reworkCount: number;
  aiCost: number;
}
```

Công thức:

```
automationPct = tasksAutomated / (tasksAutomated + tasksHuman) * 100
stpPct        = runsStraightThrough / runsTotal * 100
humanPerRun   = humanTouchMinutes / runsTotal
approvalWait  = tổng thời gian từ approval.requested → approval.decided / approvalCount
```

---

## 5. Cơ chế auto-resume — “duyệt xong AI tự chạy tiếp”

### 5.1 Trình tự

```
1. Orchestrator chạy đến node approval
   → tạo ApprovalGate
   → run.state = WAITING_APPROVAL
   → phát approval.requested
   → gửi thông báo M07 (inbox + Telegram/Zalo/Email)

2. Người duyệt quyết định
   → POST /approvals/{id}/decision
   → kiểm tra: actor HUMAN, MFA, role, level, maker–checker, four-eyes, snapshot hash
   → ghi ApprovalGate.decided
   → phát approval.decided

3. Orchestrator nhận approval.decided
   → xác minh resumeToken
   → run.state = READY_TO_RESUME
   → enqueue bước kế tiếp
   → run.state = RUNNING

4. AI Step Executor chạy các bước còn lại
   → mỗi bước phát step.started / step.succeeded
   → cập nhật progressPct, automationPct, etaAt
   → nếu lỗi: retry/compensation theo policy

5. Kết thúc
   → run.state = SUCCEEDED
   → phát run.succeeded
   → audit + thông báo
```

**Không có nút “Thực thi” ở bất kỳ đâu.** UI chỉ hiển thị trạng thái; hành động duy nhất là quyết định duyệt.

### 5.2 Watchdog chống treo

Dù event bus có mất sự kiện, hệ thống vẫn phải tiếp tục:

- Mỗi 30 giây quét các run `READY_TO_RESUME` quá 10 giây.
- Xác minh approval đã `APPROVED`, resumeToken hợp lệ.
- Tự enqueue bước kế tiếp.
- Ghi audit `run.resumed` với lý do `watchdog`.
- Nếu quá 3 lần vẫn không resume → cảnh báo P1 cho kỹ sư hệ thống.

Watchdog là **lưới an toàn**, không phải cơ chế chính. Cơ chế chính vẫn là event-driven.

### 5.3 Idempotency & compensation

Mỗi bước có `idempotencyKey`:

```
{runId}:{stepId}:{attempt}
```

Ví dụ:

- `WR-9021:api1:1` — gửi hoàn tiền PSP.
- `WR-9022:api2:1` — tạo đơn Haravan.
- `WR-9023:api2:1` — tạo vận đơn mới.

Trước khi gọi tool, orchestrator kiểm tra key đã tồn tại chưa. Nếu có, trả kết quả cũ thay vì gọi lại. Điều này chống:

- tạo 2 đơn Haravan,
- book 2 vận đơn,
- hoàn tiền 2 lần,
- gửi 2 thông báo.

Nếu bước sau thất bại sau khi bước trước đã có tác dụng phụ, orchestrator chạy **compensation**:

| Bước đã làm | Compensation |
| --- | --- |
| Giữ kho | Nhả reservation |
| Tạo đơn | Hủy đơn nháp / đánh dấu hủy |
| Book ship | Hủy vận đơn |
| Gửi hoàn tiền | Tạo yêu cầu thu hồi/đối soát |
| Gửi thông báo | Không thu hồi, ghi chú |

### 5.4 Xử lý lỗi

| Loại lỗi | Hành vi |
| --- | --- |
| Lỗi mạng/timeout | Retry backoff 3 lần, sau đó `RETRY_SCHEDULED` |
| Lỗi nghiệp vụ (hết tồn, sai giá) | `WAITING_DATA`, tạo nhiệm vụ bổ sung, không tự đoán |
| Lỗi quyền | `FAILED`, cảnh báo P1, không retry mù |
| Lỗi sau tác dụng phụ | `COMPENSATION_REQUIRED`, chạy compensation |
| Quá SLA bước | Cảnh báo, tăng cấp, không tự bỏ qua |
| AI confidence thấp | Không tự làm; tạo `WAITING_APPROVAL` nếu policy yêu cầu, hoặc `WAITING_DATA` |

---

## 6. Cơ chế human-only approval

### 6.1 Cưỡng chế 4 lớp

| Lớp | Quy tắc |
| --- | --- |
| Giao diện | Nút duyệt chỉ hiển thị cho người có quyền; AI không có phiên đăng nhập |
| API | `POST /approvals/{id}/decision` yêu cầu `actorType=HUMAN`, session hợp lệ, MFA step-up |
| Domain | Approval Service từ chối mọi actor không phải người; không có endpoint “system approve” |
| Dữ liệu | `decidedBy` bắt buộc là user ID; audit ghi actor, IP, thiết bị, thời điểm |

### 6.2 Maker–checker & four-eyes

- Người đề xuất (`makerId`) không được là người duyệt.
- L3 bắt buộc 2 người duyệt khác nhau (`checkerIds`).
- Không cho cùng một người duyệt 2 bước liên tiếp trong cùng hồ sơ.
- Nếu người duyệt vắng mặt: **delegate** có thời hạn, có audit; không auto-approve.
- Nếu quá SLA: **escalate** lên cấp cao hơn; không auto-approve.
- Nếu không ai duyệt: hồ sơ `EXPIRED`, quy trình dừng an toàn; không tự chạy.

### 6.3 Approval packet — người duyệt thấy gì

Mỗi cổng duyệt phải có:

1. **Tóm tắt quyết định:** làm gì, cho ai, số tiền/số lượng.
2. **Bằng chứng:** dữ liệu nguồn, tài liệu, link, ảnh chụp, hash.
3. **Tác động:** tài chính, tồn kho, khách hàng, pháp lý, SLA.
4. **AI đã làm gì:** các bước trước, công cụ, độ tin cậy, chi phí.
5. **Sau khi duyệt sẽ làm gì:** danh sách bước tiếp theo, tool, thời gian dự kiến.
6. **Rủi ro & phương án hoàn tác:** compensation nếu sai.
7. **Chính sách & phiên bản:** policyVersion, snapshotHash.
8. **SLA & người duyệt:** cấp, vai trò, hạn, leo thang.

### 6.4 Quyết định & leo thang

Các loại quyết định:

| Quyết định | Hành vi |
| --- | --- |
| `APPROVE` | Resume ngay, chạy tiếp |
| `APPROVE_WITH_CONDITIONS` | Resume với điều kiện gắn vào context; AI phải tuân thủ |
| `REJECT` | Dừng, lưu lý do, chạy compensation nếu cần |
| `NEED_INFO` | `WAITING_DATA`, thông báo người đề xuất, tự resume khi đủ |
| `DELEGATE` | Chuyển người duyệt có thời hạn, audit |
| `ESCALATE` | Chuyển cấp cao hơn, giữ SLA mới |

Leo thang tự động:

- 50% SLA: nhắc người duyệt.
- 80% SLA: nhắc + thông báo quản lý.
- 100% SLA: escalate lên cấp cao hơn.
- 150% SLA: cảnh báo P1, vẫn **không auto-approve**.

### 6.5 Duyệt ngoài hệ thống (không cần mở web)

Để đạt “không bấm nút trên hệ thống”, cho phép duyệt qua kênh người dùng đang dùng:

- **Telegram/Zalo:** tin nhắn có nút “Duyệt” / “Từ chối” hoặc cú pháp `DUYET AP-2611-001`.
- **Email:** link ký số dẫn tới trang xác nhận, yêu cầu MFA.
- **Mobile push:** mở app, Face ID/vân tay.
- **Voice (tùy chọn):** chỉ áp dụng cho cấp thấp, có ghi âm, không khuyến nghị cho tài chính.

Tất cả kênh ngoài đều phải:

1. Xác thực người duyệt (MFA/OTP).
2. Kiểm tra quyền & cấp.
3. Ghi audit như duyệt trên web.
4. Trả về cùng một sự kiện `approval.decided`.

---

## 7. Trải nghiệm người dùng

### 7.1 M30 — Autopilot Control Tower (`/autopilot`)

Đây là màn hình mới, trả lời trực tiếp câu hỏi: **“AI đang làm gì, bước nào chờ duyệt, duyệt xong sẽ chạy gì?”**

**KPI strip:**

| Tỷ lệ tự động hóa | Đang chạy | Chờ duyệt | STP | Phút người tiết kiệm | Chi phí AI |
| --- | --- | --- | --- | --- | --- |
| 91,4% | 18 | 6 | 82% | 1.240 phút | 4,2tr |

**Bảng điều phối realtime (5 cột):**

```
┌──────────────┬──────────────┬──────────────┬──────────────┬──────────────┐
│ AI ĐANG CHẠY │ CHỜ DUYỆT    │ CHỜ DỮ LIỆU  │ HOÀN TẤT     │ LỖI / HOÀN   │
├──────────────┼──────────────┼──────────────┼──────────────┼──────────────┤
│ Đơn ca đêm   │ Hoàn tiền    │ Đơn thiếu    │ Sao lưu      │ Book ship    │
│ Bước 4/8     │ AP-2611-001  │ địa chỉ      │ 13:45        │ quá hạn      │
│ 62% · 8s    │ L3 · 42:10   │ Bước 3/7     │ 100%         │ Retry 2/3    │
│ [Xem]        │ [Xem hồ sơ]  │ [Xem]        │ [Xem]        │ [Xem]        │
└──────────────┴──────────────┴──────────────┴──────────────┴──────────────┘
```

**Thẻ run hiển thị:**

- Tên quy trình + đối tượng.
- Bước hiện tại + tổng số bước.
- Progress bar + % tự động.
- AI đang dùng tool gì, độ tin cậy, thời gian đã chạy.
- Nếu chờ duyệt: cấp duyệt, vai trò, người duyệt, SLA còn lại, nút “Mở hồ sơ”.
- Nếu chờ dữ liệu: thiếu gì, ai cần bổ sung, ETA.
- Nếu lỗi: lỗi gì, retry mấy lần, compensation đã chạy chưa.

### 7.2 Step Timeline — thành phần dùng chung

Đây là phần quan trọng nhất để “hiển thị chi tiết khi AI thực hiện đến bước nào và bước nào chờ được duyệt”.

```
┌─────────────────────────────────────────────────────────────────────┐
│ WR-9021 · Hoàn tiền UMB-2611-1004 · 1.250.000₫                     │
│ Trạng thái: CHỜ DUYỆT · Bước 3/8 · 62% · ETA sau duyệt: ~6 giây     │
├─────────────────────────────────────────────────────────────────────┤
│ ✅ 1. Sự kiện: khách yêu cầu hoàn          SYSTEM   0,2s            │
│ ✅ 2. AI đối chiếu thanh toán & trả hàng    AI       2,1s · 98%      │
│      Tool: finance.read, orders.read · 320 tín dụng                 │
│ ⏸  3. Kế toán duyệt                         HUMAN    chờ 42:10      │
│      Người duyệt: Đặng Thùy Dương · L3 · đã MFA                     │
│      [Mở hồ sơ duyệt]  ← hành động duy nhất                         │
│ ⚪ 4. Vận hành/CEO duyệt (four-eyes)         HUMAN    chờ bước 3     │
│ ⚪ 5. AI gửi hoàn tiền PSP                   AI       ~2s · tự động  │
│ ⚪ 6. Chờ PSP xác nhận                       SYSTEM   ~30s · tự động │
│ ⚪ 7. AI đối soát & ghi sổ                    AI       ~1s · tự động  │
│ ⚪ 8. Thông báo & audit                      SYSTEM   ~1s · tự động  │
└─────────────────────────────────────────────────────────────────────┘
```

Quy ước icon:

- ✅ đã xong
- 🔵 đang chạy (pulse)
- ⏸ chờ duyệt (màu warn, nổi bật)
- ⚪ chưa chạy, sẽ tự chạy
- ❌ lỗi
- 🔁 retry
- ↩️ compensation

Mỗi bước có thể mở rộng để xem:

- Input hash, output ref.
- Tool calls, model, prompt version.
- Confidence, guardrail checks.
- Thời gian, chi phí.
- Bằng chứng.
- Người thực hiện.

### 7.3 Nâng cấp M13 — Trung tâm xét duyệt

Giữ nguyên tinh thần “duyệt là quyết định, không phải thực thi”, bổ sung:

1. **Lọc đúng “Chờ tôi duyệt”:** theo vai trò, cấp duyệt, phạm vi chi nhánh, delegation.
2. **Process context:** hiển thị run, bước x/y, AI đã làm gì, bước tiếp theo.
3. **“Sau khi duyệt sẽ làm gì”:** preview các bước AI sẽ tự chạy.
4. **Duyệt một lần:** sau khi bấm duyệt, panel chuyển sang live progress “AI đang chạy bước 5/8” → “Hoàn tất”, không cần rời trang.
5. **Bulk approve** cho các hồ sơ cùng policy, cùng cấp, cùng rủi ro thấp.
6. **Delegate/Escalate** có thời hạn, có audit.
7. **Approval packet completeness:** chặn duyệt nếu thiếu bằng chứng bắt buộc.
8. **Duyệt ngoài hệ thống:** hiển thị trạng thái “đã gửi Telegram”, “đã duyệt qua email”.

### 7.4 Nâng cấp M25 — Trình dựng quy trình

1. **Node approval là first-class:** không chỉ lane `alt`; có cấp, vai trò, SLA, four-eyes, điều kiện kích hoạt.
2. **Live run view:** step timeline dùng chung, actor icon, trạng thái, auto-resume badge.
3. **Automation coverage theo quy trình:** % bước AI/hệ thống, số cổng duyệt, thời gian chờ duyệt.
4. **Stuck detection:** bước chạy quá ngưỡng → cảnh báo.
5. **Dry-run mô phỏng cả auto-resume:** sau khi duyệt giả lập, chạy tiếp các bước còn lại.
6. **Version & rollback** giữ nguyên.

### 7.5 Nâng cấp M12, M01, M07

- **M12:** thêm “Automation coverage theo tác nhân”, “Step activity feed”, “Chi phí theo bước”.
- **M01:** thêm gauge 90%, “Phút người tiết kiệm”, “Top 5 hồ sơ chờ duyệt lâu nhất”, “Nút thắt cổ chai”.
- **M07:** thông báo duyệt có hành động (deep link + duyệt nhanh), nhắc SLA, leo thang, fallback kênh.

### 7.6 Mockup màn hình M30 (ASCII)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ M30 · Autopilot Control Tower                    [MOCK] [AI đang chạy ●]   │
│ AI tự động 91,4% · 18 đang chạy · 6 chờ duyệt · STP 82%                    │
├─────────────────────────────────────────────────────────────────────────────┤
│ [Tổng quan] [Pipeline] [Cổng duyệt] [Quy trình] [Đo lường]                 │
├─────────────────────────────────────────────────────────────────────────────┤
│ AI ĐANG CHẠY (18)          CHỜ DUYỆT (6)          CHỜ DỮ LIỆU (3)          │
│ ┌──────────────────────┐  ┌──────────────────────┐  ┌──────────────────────┐│
│ │ Đơn ca đêm           │  │ Hoàn tiền            │  │ Đơn thiếu địa chỉ    ││
│ │ Bước 4/8 · 62%       │  │ AP-2611-001 · L3     │  │ Bước 3/7 · 45%       ││
│ │ AI: giữ hàng FEFO    │  │ 1.250.000₫ · 42:10   │  │ Thiếu: địa chỉ giao  ││
│ │ 8s · 98% · 320 tín dụng│ │ Người duyệt: NTH     │  │ Người bổ sung: LQB   ││
│ │ [Xem timeline]       │  │ [Mở hồ sơ duyệt]     │  │ [Xem timeline]       ││
│ └──────────────────────┘  └──────────────────────┘  └──────────────────────┘│
├─────────────────────────────────────────────────────────────────────────────┤
│ CHI TIẾT RUN WR-9021                                                       │
│ ✅ 1. Sự kiện khách yêu cầu hoàn       SYSTEM  0,2s                         │
│ ✅ 2. AI đối chiếu thanh toán           AI      2,1s · 98%                  │
│ ⏸  3. Kế toán duyệt                     HUMAN   chờ 42:10                  │
│ ⚪ 4. Vận hành/CEO duyệt                HUMAN   chờ bước 3                 │
│ ⚪ 5. AI gửi hoàn tiền PSP              AI      tự động sau duyệt           │
│ ⚪ 6. Chờ PSP xác nhận                  SYSTEM  tự động                     │
│ ⚪ 7. AI đối soát & ghi sổ               AI      tự động                     │
│ ⚪ 8. Thông báo & audit                 SYSTEM  tự động                     │
│                                                                             │
│ Sau khi duyệt: AI sẽ gửi hoàn tiền, chờ PSP, đối soát, thông báo.           │
│ Không cần bấm thêm nút nào.                                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 8. Quy trình mẫu end-to-end

### 8.1 Hoàn tiền (WF-05) — 8 bước, 1 cổng duyệt kép

| # | Bước | Ai | Thời gian | Tự động |
| --- | --- | --- | --- | --- |
| 1 | Sự kiện `refund.requested` | SYSTEM | 0,2s | ✅ |
| 2 | AI đối chiếu thanh toán, trả hàng, chính sách | AI | 2,1s | ✅ |
| 3 | Kế toán duyệt (maker) | HUMAN | chờ | ⏸ |
| 4 | Vận hành/CEO duyệt (checker, four-eyes) | HUMAN | chờ | ⏸ |
| 5 | AI gửi hoàn tiền PSP | AI | 2s | ✅ sau duyệt |
| 6 | Chờ PSP xác nhận | SYSTEM | ~30s | ✅ |
| 7 | AI đối soát & ghi sổ | AI | 1s | ✅ |
| 8 | Thông báo & audit | SYSTEM | 1s | ✅ |

Điểm mấu chốt:

- AI làm 5/6 bước thực thi (83%), người làm 2 bước duyệt.
- Sau bước 4, AI tự chạy 5→8.
- Nếu PSP lỗi: retry; nếu vẫn lỗi: compensation + cảnh báo.
- Không có nút “Thực thi” sau bước 4.

### 8.2 Đơn ca đêm (WF-01) — 10 bước, 0 cổng duyệt nếu trong chính sách

| # | Bước | Ai | Ghi chú |
| --- | --- | --- | --- |
| 1 | Tin nhắn khách 23:00–06:00 | SYSTEM | |
| 2 | Kiểm tra điều kiện AI | SYSTEM | |
| 3 | AI trích xuất & tư vấn | AI | có citation |
| 4 | Khách xác nhận giỏ | SYSTEM | chờ sự kiện |
| 5 | Kiểm tra chính sách giá | SYSTEM | |
| 6 | Giữ hàng FEFO | AI/API | idempotent |
| 7 | Tạo đơn Haravan | AI/API | idempotent |
| 8 | Chờ kho soạn hàng | SYSTEM | quét SKU/lô |
| 9 | Book vận đơn | AI/API | sau 07:00 |
| 10 | Gửi mã đơn & bảo quản | SYSTEM | |

Nếu vượt chính sách giá → chèn cổng duyệt L3 giữa bước 5 và 6. Đây là **duyệt ngoại lệ**, không phải duyệt mặc định. Đây là cách đạt 90% mà không biến mọi đơn thành hồ sơ duyệt.

### 8.3 Chuỗi lạnh (WF-04) — 7 bước, 1 cổng QA

| # | Bước | Ai | Ghi chú |
| --- | --- | --- | --- |
| 1 | Telemetry vượt ngưỡng | SYSTEM | |
| 2 | Kiểm tra thời lượng/chất lượng | SYSTEM | hysteresis |
| 3 | Tìm lô ảnh hưởng | AI/API | |
| 4 | Khóa lô tự động | AI/API | quy tắc an toàn |
| 5 | Thông báo P0 | SYSTEM | |
| 6 | QA đánh giá phát hành/giữ | HUMAN | cổng duyệt |
| 7 | Tổng hợp bằng chứng & CAPA | AI | sau duyệt |

Lưu ý: QA **không tự release**; AI chỉ tổng hợp bằng chứng. Đúng với nguyên tắc “không test = HOLD”.

---

## 9. Ma trận AI vs người

| Nhóm công việc | AI/hệ thống | Người duyệt | Ghi chú |
| --- | --- | --- | --- |
| Đọc/trích xuất dữ liệu | ✅ | — | có citation |
| Phân loại, gợi ý, soạn nháp | ✅ | — | có confidence |
| Kiểm tra chính sách | ✅ | — | policy engine |
| Tạo đơn, giữ kho, book ship | ✅ | — | idempotent |
| Gửi thông báo | ✅ | — | M07 |
| Đối soát, ghi sổ | ✅ | — | sau khi đủ chứng từ |
| Hoàn tiền trên ngưỡng | ✅ chuẩn bị | ✅ | L2/L3 |
| Giảm giá ngoài chính sách | ✅ chuẩn bị | ✅ | L3 |
| Điều chỉnh tồn kho | ✅ chuẩn bị | ✅ | L2/L3 |
| Phát hành PO | ✅ chuẩn bị | ✅ | L3 |
| QA release lô | ✅ tổng hợp | ✅ | QA/QC |
| Phát hành workflow | ✅ chạy thử | ✅ | Chủ nghiệp vụ |
| Xóa/khôi phục dữ liệu | ✅ chuẩn bị | ✅ | Kỹ sư + quản trị |
| Thao tác vật lý (soạn hàng, kiểm kê) | — | người/vật lý | ngoài phạm vi phần mềm |

Nguyên tắc: **AI làm mọi thứ có thể làm mà không cần quyết định chịu trách nhiệm; người chỉ quyết định.**

---

## 10. Lộ trình & thay đổi mã nguồn

### 10.1 Lộ trình 5 giai đoạn

| Giai đoạn | Thời lượng | Nội dung | Tiêu chí nghiệm thu |
| --- | --- | --- | --- |
| **P0 — Visibility** | 2–3 ngày | Types mới, seed `ProcessRun`, trang M30 read-only, `ProcessTimeline` | Mở M30 thấy đúng bước AI/người/chờ duyệt |
| **P1 — Auto-resume** | 4–6 ngày | Orchestrator mô phỏng, `PROCESS_TICK`, resume sau duyệt, bỏ `setTimeout` khỏi page | Duyệt → ≤2s bước kế tiếp chạy → hoàn tất, không bấm thêm |
| **P2 — Approval routing** | 5–7 ngày | Lọc đúng người duyệt, SLA, nhắc, escalate, delegate, four-eyes | “Chờ tôi duyệt” đúng thẩm quyền; quá SLA tự escalate |
| **P3 — Metrics** | 3–5 ngày | Automation/STP/human touch, dashboard M01/M12/M30 | Số liệu khớp audit, không đếm ảo |
| **P4 — Production** | 2–4 tuần | Backend durable execution, event bus, idempotency, compensation, out-of-band approval | Chạy thật, có audit, có DR |

### 10.2 Thay đổi file cụ thể (bản dựng hiện tại)

| File | Thay đổi |
| --- | --- |
| `apps/web/src/lib/types.ts` | Thêm `ActorType`, `StepKind`, `StepState`, `ProcessStep`, `ProcessRun`, `ApprovalGate`, `StepEvent`, `AutomationMetricDaily` |
| `apps/web/src/data/processes.ts` | Seed 10–12 process run cho 7 workflow, có bước AI/người/chờ duyệt |
| `apps/web/src/data/workflows.ts` | Chuyển node duyệt thành first-class; thêm `kind`, `actorType`, `approval` metadata |
| `apps/web/src/store/AppStore.tsx` | Thêm `PROCESS_TICK`, `RESUME_PROCESS`, `ADVANCE_STEP`, `ESCALATE_APPROVAL`; `DECIDE_APPROVAL` tự resume; watchdog |
| `apps/web/src/pages/Autopilot.tsx` | Trang M30 mới: KPI, pipeline, step timeline, drawer |
| `apps/web/src/components/ProcessTimeline.tsx` | Component dùng chung cho M30/M13/M25/M12 |
| `apps/web/src/pages/Approvals.tsx` | Bỏ `setTimeout`; thêm process context, preview sau duyệt, live progress, bulk/delegate/escalate |
| `apps/web/src/pages/Workflows.tsx` | Dùng `ProcessTimeline`; thêm automation coverage, stuck detection |
| `apps/web/src/pages/Dashboard.tsx` | Thêm gauge 90%, phút tiết kiệm, top chờ duyệt |
| `apps/web/src/pages/AICenter.tsx` | Thêm automation theo tác nhân, step activity |
| `apps/web/src/pages/Notifications.tsx` | Thông báo duyệt có hành động, nhắc SLA |
| `apps/web/src/data/modules.ts` | Thêm M30 `/autopilot` |
| `apps/web/src/App.tsx` | Route M30 + Guard |
| `apps/web/src/lib/rbac.ts` | Thêm quyền `automation.view` (xem), `automation.control` (dừng/khôi phục) — **không** thêm quyền AI duyệt |
| `apps/web/src/data/modules.ts` | M30 group `exec`, env `MOCK`, metric `91,4%` |

### 10.3 Acceptance tests

1. **Auto-resume:** duyệt AP-2611-001 → trong ≤2s bước 5 chuyển `RUNNING`, sau đó `DONE`; run `SUCCEEDED`; không bấm nút nào khác.
2. **Reject:** từ chối → run `REJECTED`; không bước nào chạy tiếp; compensation nếu đã có tác dụng phụ.
3. **Need info:** yêu cầu bổ sung → `WAITING_DATA`; khi dữ liệu về → tự resume.
4. **Sai cấp:** người L1 duyệt hồ sơ L3 → chặn, audit `DENIED`.
5. **Tự duyệt:** người đề xuất tự duyệt → chặn.
6. **AI duyệt:** actor `workflow-engine` gọi quyết định → chặn ở domain.
7. **Four-eyes:** cùng một người duyệt 2 bước L3 → chặn.
8. **Watchdog:** giả lập mất event `approval.decided` → watchdog resume trong ≤30s.
9. **Idempotency:** gọi lại bước tạo đơn 2 lần → chỉ 1 đơn.
10. **Compensation:** bước 5 lỗi sau khi đã gửi tiền → tạo yêu cầu thu hồi/đối soát.
11. **Metrics:** automationPct khớp số bước AI/hệ thống; không tính cổng duyệt.
12. **Không nút thứ hai:** tìm toàn bộ UI không còn nút “Thực thi” sau duyệt.

---

## 11. Rủi ro & kiểm soát

| Rủi ro | Tác động | Kiểm soát |
| --- | --- | --- |
| AI tự duyệt hoặc duyệt hộ | Gian lận, mất kiểm soát | Domain chặn actor không phải HUMAN; audit; alert |
| Auto-resume chạy lặp | Tạo trùng đơn/hoàn tiền | Idempotency key + outbox + unique constraint |
| Duyệt quá tải | Người duyệt mệt, chậm SLA | Chỉ duyệt ngoại lệ; bulk; delegate; policy rõ |
| AI confidence thấp vẫn chạy | Sai nghiệp vụ | Ngưỡng confidence; guardrail; fallback |
| Mất sự kiện | Run treo | Watchdog + outbox + retry |
| Tác dụng phụ không hoàn tác được | Thiệt hại tài chính | Compensation + giới hạn tiền + duyệt kép |
| 90% là số ảo | Mất niềm tin | Định nghĩa metric; audit mẫu; báo cáo minh bạch |
| Lộ PII | Vi phạm | Che PII; least privilege; log không chứa nội dung nhạy cảm |
| Phụ thuộc nhà cung cấp workflow | Khó chuyển | Trừu tượng hóa orchestrator; lưu định nghĩa độc lập |
| Thay đổi quy trình gây sốc | Nhân viên phản đối | Pilot 1 quy trình; đào tạo; đo trước/sau |

---

## 12. KPI & nghiệm thu

| KPI | Công thức | Mục tiêu | Tần suất |
| --- | --- | --- | --- |
| Automation coverage | tác vụ AI/hệ thống / tổng tác vụ (trừ duyệt) | ≥ 90% | ngày |
| STP | run 0 điểm chạm người / tổng run | ≥ 80% | ngày |
| Human touch / run | phút người / số run | ≤ 1,5 phút | tuần |
| Approval wait | thời gian chờ duyệt / số hồ sơ | ≤ 30 phút | ngày |
| Approval SLA hit | hồ sơ duyệt trong hạn / tổng | ≥ 95% | tuần |
| Rework rate | run phải làm lại / tổng run | ≤ 2% | tuần |
| Auto-resume latency | từ `approval.decided` đến bước kế tiếp | ≤ 2 giây | realtime |
| Watchdog recovery | run treo được cứu / run treo | 100% | realtime |
| AI cost / run | tổng chi phí AI / số run | theo ngân sách | ngày |
| Incident from automation | sự cố do AI gây ra / tổng sự cố | ≤ 1% | tháng |

---

## 13. Khuyến nghị ưu tiên

Nếu chỉ làm 3 việc trước, hãy làm theo thứ tự:

1. **M30 Control Tower + ProcessTimeline** — tạo “cửa sổ nhìn vào AI”. Không có bước này, mọi thứ khác không kiểm chứng được.
2. **Orchestrator auto-resume** — biến “duyệt xong tự chạy” thành cơ chế thật, không phụ thuộc nút bấm.
3. **Human-only enforcement + metrics** — khóa chặt quyền duyệt và chứng minh 90% bằng số liệu.

Sau đó mới mở rộng: duyệt ngoài hệ thống, delegate/escalate, four-eyes nâng cao, backend durable execution.

**Không nên làm:**

- Không để AI tự duyệt để “đạt 90%” — sẽ phá vỡ yêu cầu cốt lõi.
- Không tạo cổng duyệt cho mọi bước — sẽ biến 90% thành 10%.
- Không đo automation bằng “số node AI có trong sơ đồ” — phải đo bằng tác vụ thực tế.
- Không dùng `setTimeout` trong UI để giả lập auto-resume — phải là sự kiện từ orchestrator.
- Không cho service account có quyền `approvals.decide`.

---

## 14. Câu hỏi cần chốt trước khi triển khai

1. **Định nghĩa 90%:** theo khối lượng tác vụ, theo doanh thu, hay theo số run? (Đề xuất: khối lượng tác vụ, tách duyệt.)
2. **Danh sách cổng duyệt bắt buộc:** module nào, ngưỡng nào, cấp nào?
3. **Ai duyệt cấp nào:** ma trận vai trò × cấp × hạn mức × chi nhánh?
4. **SLA duyệt:** bao nhiêu phút cho từng cấp? Ai nhận leo thang?
5. **Duyệt ngoài hệ thống:** có cho phép Telegram/Zalo/Email không? MFA thế nào?
6. **Duyệt có điều kiện:** có cần không? Ai được đặt điều kiện?
7. **Four-eyes:** áp dụng cho L3 hay tất cả tài chính?
8. **Hạ tầng backend:** đã có Temporal/Camunda/Kafka chưa? Có yêu cầu on-prem không?
9. **Mức độ tự chủ:** AI có được tự chạy khi confidence cao mà không cần duyệt không? (Đề xuất: có, nhưng chỉ với bước không phải cổng duyệt.)
10. **Dữ liệu thật:** khi nào kết nối Haravan/GHN/PSP? Ai chịu trách nhiệm kiểm thử?

---

## 15. Kết luận

Hệ thống hiện tại **đủ nền tảng** để nâng cấp thành Autopilot 90, nhưng cần thêm một lớp điều phối và một màn hình điều khiển.

Ba câu trả lời ngắn:

- **Có nên nâng cấp không?** Có. Nên làm ngay lớp Orchestrator + M30 Control Tower.
- **Có đạt 90% không?** Có thể, nếu định nghĩa đúng và chỉ duyệt ngoại lệ. Không nên hứa 90% cho mọi quy trình.
- **Có bỏ được nút bấm không?** Bỏ được mọi nút vận hành; chỉ giữ duyệt — vì duyệt là quyết định của con người, không thể tự động hóa mà vẫn gọi là “con người duyệt”.

Nếu triển khai theo lộ trình P0 → P4, hệ thống sẽ đạt đúng mô hình:

> **AI làm, người duyệt, hệ thống tự chạy tiếp.**
