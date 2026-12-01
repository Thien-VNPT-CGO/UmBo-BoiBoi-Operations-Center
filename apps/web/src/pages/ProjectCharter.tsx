import { Link } from "react-router-dom";
import {
  ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, Building2, CheckCircle2, ClipboardList,
  FileText, GitBranch, Layers, Network, Route, ScrollText, ShieldAlert, Target, Users,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, KpiCard, Timeline, ToneChip } from "../components/ui";
import { moduleByCode } from "../data/modules";
import { cn } from "../lib/utils";

/* 12 phân hệ theo Đề án Trung tâm điều hành v1.0 */
const sections = [
  {
    n: "01", title: "Quản lý đơn hàng", vn: "Quản lý đơn hàng", modules: ["M02"],
    state: "Đã có", tone: "ok",
    bullets: [
      "Tích hợp Haravan của cả hai thương hiệu Ụm Bò Milk và Bối Bối.",
      "Theo dõi đơn theo thương hiệu, chi nhánh và nhân viên phụ trách.",
      "Quản lý đơn chờ xác nhận / thanh toán / đóng gói / giao hàng.",
      "Phát hiện đơn bỏ sót, trùng lặp hoặc xử lý quá thời gian.",
      "Lịch sử thay đổi và người chịu trách nhiệm xử lý.",
    ],
  },
  {
    n: "02", title: "Quản lý vận chuyển", vn: "Quản lý vận chuyển", modules: ["M06"],
    state: "Đã có", tone: "ok",
    bullets: [
      "Tạo vận đơn khi API đối tác hỗ trợ, chống tạo vận đơn trùng.",
      "Theo dõi tiến độ, thời gian lấy hàng và giao dự kiến.",
      "Cảnh báo giao chậm, giao thất bại, chưa lấy hàng.",
      "Quản lý đơn hoàn, nguyên nhân, chi phí phát sinh.",
      "Đối soát COD và thống kê hiệu suất từng đơn vị vận chuyển.",
    ],
  },
  {
    n: "03", title: "Quản lý sản phẩm", vn: "Quản lý sản phẩm", modules: ["M28"],
    state: "Mới bổ sung", tone: "info",
    bullets: [
      "Đồng bộ danh mục sản phẩm của hai thương hiệu.",
      "Quản lý mã sản phẩm, SKU và phiên bản sản phẩm.",
      "Quản lý giá bán, giá vốn và chương trình khuyến mãi.",
      "Trạng thái kinh doanh, sản lượng và hiệu quả từng SKU.",
      "Lịch sử thay đổi thông tin và giá bán.",
    ],
  },
  {
    n: "04", title: "Quản lý tồn kho", vn: "Quản lý tồn kho", modules: ["M08", "M16"],
    state: "Đã có", tone: "ok",
    bullets: [
      "Đồng bộ tồn kho Haravan, tách tồn thực tế và tồn khả dụng.",
      "Theo dõi nhập / xuất / chuyển kho, hàng đã giữ cho đơn.",
      "Kiểm soát mã lô, hạn sử dụng, hàng cận hạn dùng.",
      "Cảnh báo sắp hết, tồn cao, chênh lệch tồn.",
      "Dự báo nhu cầu nhập hàng và sản xuất từ lịch sử tiêu thụ.",
    ],
  },
  {
    n: "05", title: "Quản lý khách hàng", vn: "Quản lý khách hàng (CRM)", modules: ["M19"],
    state: "Đã có", tone: "ok",
    bullets: [
      "Đồng bộ khách hàng từ các kênh bán hàng.",
      "Lịch sử mua hàng, tương tác, khiếu nại và chăm sóc.",
      "Phân loại mới / cũ / VIP / khách sỉ.",
      "Tần suất và giá trị mua hàng, phát hiện khách lâu chưa quay lại.",
      "Kiểm soát quyền truy cập và bảo mật dữ liệu khách hàng.",
    ],
  },
  {
    n: "06", title: "AI giám sát bán hàng", vn: "AI giám sát nhân viên bán hàng", modules: ["M03", "M04"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Tích hợp HaraSocial của hai thương hiệu theo quyền được cấp.",
      "Phát hiện tin nhắn/bình luận chưa phản hồi, hội thoại bỏ dở.",
      "Phát hiện khách có nhu cầu đặt hàng nhưng chưa lên đơn.",
      "Đo tốc độ phản hồi, tỷ lệ chốt, tỷ lệ bỏ sót khách.",
      "AI nhận diện ý định, cơ hội bị bỏ lỡ, khiếu nại, thông tin sai lệch.",
      "Cảnh báo 5 → 10 → 15 phút, gắn thẻ Zalo, chuyển cấp quản lý.",
    ],
  },
  {
    n: "07", title: "Tự động hóa bán hàng", vn: "Tự động hóa bán hàng", modules: ["M03", "M25"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Tiếp nhận, phân loại nhu cầu và tư vấn sản phẩm tự động.",
      "Xác nhận thông tin và tạo đơn; nhắc khách chưa hoàn tất.",
      "Bán ngoài giờ 23:00–06:00, bàn giao cho người khi vượt khả năng.",
      "Kiểm tra giá, khuyến mãi, tồn kho trước khi xác nhận.",
      "Ghi nhận rõ đơn do AI hay nhân viên thực hiện.",
    ],
  },
  {
    n: "08", title: "Tài chính & báo cáo", vn: "Tài chính & báo cáo", modules: ["M09", "M01"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Doanh thu theo ngày/tuần/tháng/quý/năm, thương hiệu, chi nhánh, kênh.",
      "Doanh thu theo từng nhân viên và phương thức thanh toán.",
      "Công nợ và COD chưa đối soát; chiết khấu, hủy, hoàn tiền.",
      "Giá vốn, chi phí vận chuyển, lợi nhuận gộp.",
      "Phân biệt doanh thu đặt hàng – doanh thu thực tế – tiền đã thu.",
      "Tự động xuất báo cáo định kỳ, cảnh báo chênh lệch.",
    ],
  },
  {
    n: "09", title: "Hiệu suất nhân viên", vn: "Giám sát hiệu suất nhân viên", modules: ["M22", "M04"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Hiệu suất theo nhân viên, bộ phận và ca làm việc.",
      "Số khách đã tiếp nhận, số đơn đã xử lý.",
      "Tốc độ phản hồi và tỷ lệ chốt đơn.",
      "Ghi nhận bỏ sót khách, số cảnh báo và thời gian khắc phục.",
      "Tổng hợp KPI; nghiên cứu tích hợp hệ thống nhân sự hiện tại.",
    ],
  },
  {
    n: "10", title: "Bảng điều khiển điều hành", vn: "Trung tâm điều hành", modules: ["M01", "M27"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Doanh thu, đơn hàng, khách hàng, vận chuyển, tồn kho.",
      "Hiệu suất nhân viên và tình trạng chăm sóc khách hàng.",
      "Công nợ, đối soát, danh sách vấn đề cần xử lý.",
      "Cảnh báo vận hành quan trọng và phân tích từ AI.",
      "Xem toàn hệ thống hoặc riêng thương hiệu / chi nhánh / bộ phận / nhân viên.",
    ],
  },
  {
    n: "11", title: "Trung tâm thông báo", vn: "Trung tâm thông báo", modules: ["M07"],
    state: "Đã có", tone: "ok",
    bullets: [
      "Tập trung toàn bộ cảnh báo từ các phân hệ.",
      "Phân loại thông thường / quan trọng / khẩn cấp.",
      "Tự xác định người chịu trách nhiệm và kênh gửi.",
      "Thiết lập thời hạn xử lý, tự chuyển cấp khi quá hạn.",
      "Lưu lịch sử xử lý và kết quả khắc phục.",
    ],
  },
  {
    n: "12", title: "Quản trị hệ thống", vn: "Quản trị hệ thống", modules: ["M10", "M11", "M15", "M14"],
    state: "Đã có · mở rộng", tone: "info",
    bullets: [
      "Tài khoản, phân quyền theo thương hiệu / chi nhánh / bộ phận / chức vụ.",
      "Quản lý kết nối API và trạng thái đồng bộ dữ liệu.",
      "Cảnh báo lỗi kết nối, lỗi đồng bộ.",
      "Nhật ký hoạt động; kiểm soát sửa, duyệt, xuất dữ liệu.",
      "Sao lưu, khôi phục và bảo mật hệ thống.",
    ],
  },
];

const architecture = [
  { title: "Nền tảng bên ngoài", detail: "Haravan (2 thương hiệu) · HaraSocial (2 thương hiệu) · Nhà vận chuyển · Zalo OA", tone: "slate", icon: Building2 },
  { title: "Tích hợp & trung tâm dữ liệu", detail: "API · Webhook · Đồng bộ · Chuẩn hóa dữ liệu · Kiểm soát lỗi · Chống trùng", tone: "info", icon: Network },
  { title: "Phân hệ nghiệp vụ", detail: "Đơn hàng · Vận chuyển · Sản phẩm · Tồn kho · Khách hàng · Tài chính · AI giám sát bán hàng · Nhân sự & KPI", tone: "brand", icon: Layers },
  { title: "Bộ máy AI & tự động hóa", detail: "Phân tích · Phát hiện bất thường · Tự động hóa · Phân công xử lý", tone: "violet", icon: GitBranch },
  { title: "Trung tâm thông báo & bảng điều khiển điều hành", detail: "Cảnh báo, Zalo, phân cấp xử lý · Báo cáo, giám sát, điều hành", tone: "ok", icon: BadgeCheck },
];

const phases = [
  { n: "1", name: "Khảo sát & chuẩn hóa nghiệp vụ", detail: "Thu thập yêu cầu, phân tích quy trình, thống nhất phạm vi. Đầu ra: BRD 16 mục + ma trận phân quyền.", state: "Cần bổ sung", tone: "warn" },
  { n: "2", name: "Xây dựng nền tảng quản trị", detail: "Haravan, đơn hàng, sản phẩm, khách hàng, tồn kho, vận chuyển.", state: "Haravan thật", tone: "ok" },
  { n: "3", name: "Tích hợp AI & tự động hóa", detail: "Giám sát bán hàng, cảnh báo, chăm sóc khách hàng, hỗ trợ bán hàng tự động.", state: "Chờ dữ liệu", tone: "warn" },
  { n: "4", name: "Quản trị chuyên sâu", detail: "Báo cáo tài chính, KPI, hiệu suất nhân viên, trung tâm điều hành.", state: "Chờ dữ liệu", tone: "warn" },
  { n: "5", name: "Kiểm thử & vận hành", detail: "Kiểm thử từng chức năng, đối chiếu dữ liệu, nghiệm thu, đào tạo, chính thức.", state: "Chưa bắt đầu", tone: "slate" },
];

const risks = [
  { risk: "Phụ thuộc phần mềm bên ngoài", control: "Xác minh quyền API Haravan, HaraSocial, Zalo và nhà vận chuyển trước khi cam kết chức năng.", owner: "Kỹ thuật" },
  { risk: "Xung đột dữ liệu", control: "Xác định hệ thống nguồn gốc (hệ thống nguồn gốc) cho từng nghiệp vụ.", owner: "Kỹ thuật + Nghiệp vụ" },
  { risk: "Sai lệch tồn kho", control: "Cơ chế đối chiếu định kỳ và xử lý chênh lệch có bằng chứng.", owner: "Kho" },
  { risk: "AI đánh giá sai nhân viên", control: "Bắt buộc bằng chứng và bước xét duyệt trước khi trừ KPI.", owner: "Nhân sự" },
  { risk: "Tạo đơn hàng trùng", control: "Khóa chống trùng, chống thực hiện giao dịch lặp lại.", owner: "Kỹ thuật" },
  { risk: "Cảnh báo quá nhiều", control: "Phân cấp nghiêm trọng, gộp cảnh báo trùng, giờ yên tĩnh.", owner: "Vận hành" },
  { risk: "Mất kết nối API", control: "Thử lại có giãn cách, phục hồi, hàng đợi không mất sự kiện, cảnh báo lỗi.", owner: "Kỹ thuật" },
  { risk: "Rò rỉ dữ liệu", control: "Phân quyền, mã hóa, che PII, nhật ký truy cập và kiểm toán.", owner: "Bảo mật" },
];

const brdItems = [
  ["Tên chức năng", "Chức năng cần xây dựng"],
  ["Mục đích", "Giải quyết vấn đề gì trong vận hành?"],
  ["Hiện trạng", "Quy trình hiện tại đang thực hiện thế nào?"],
  ["Vấn đề tồn tại", "Sai sót, bất cập thường xuyên xảy ra"],
  ["Đối tượng sử dụng", "Nhân viên, quản lý hay ban giám đốc"],
  ["Dữ liệu đầu vào", "Dữ liệu được lấy từ đâu?"],
  ["Quy trình xử lý", "Chi tiết từng bước thực hiện"],
  ["Điều kiện xử lý", "Các quy định và điều kiện nghiệp vụ"],
  ["Tự động hóa", "Thao tác nào hệ thống có thể tự thực hiện?"],
  ["Ngoại lệ", "Xử lý thế nào khi phát sinh bất thường?"],
  ["Cảnh báo", "Khi nào cảnh báo và cảnh báo cho ai?"],
  ["Trách nhiệm", "Ai chịu trách nhiệm xử lý và phê duyệt?"],
  ["Phân quyền", "Ai được xem, tạo, sửa, duyệt hoặc hủy?"],
  ["Kết quả đầu ra", "Dữ liệu, báo cáo hoặc kết quả cần nhận được"],
  ["Tiêu chí nghiệm thu", "Điều kiện xác định chức năng hoạt động chính xác"],
  ["Mức độ ưu tiên", "Bắt buộc, cần thiết hoặc phát triển sau"],
];

const exampleFlow = [
  { at: "T+0", title: "Khách gửi tin nhắn đến Fanpage", detail: "HaraSocial ghi nhận, xác định nhân viên phụ trách.", tone: "info" },
  { at: "T+5", title: "Cảnh báo lần 1", detail: "Chưa phản hồi sau 5 phút → nhắc người phụ trách qua Hộp thư.", tone: "warn" },
  { at: "T+10", title: "Cảnh báo nhóm Zalo", detail: "Gắn thẻ tên nhân viên chịu trách nhiệm nếu tích hợp được xác minh.", tone: "warn" },
  { at: "T+15", title: "Chuyển cấp quản lý", detail: "Chuyển cấp quản lý chi nhánh, mở sự cố nếu tiếp tục bỏ sót.", tone: "danger" },
  { at: "T+?", title: "Nhân viên phản hồi", detail: "Ghi nhận thời gian xử lý, AI kiểm tra nhu cầu khách đã được giải quyết chưa.", tone: "ok" },
  { at: "Cuối ngày", title: "Tổng hợp & duyệt", detail: "Lưu lịch sử, báo cáo cuối ngày; quản lý kiểm tra bất thường trước khi dùng cho KPI.", tone: "brand" },
];

function ModuleLink({ code }: { code: string }) {
  const m = moduleByCode[code];
  if (!m) return <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[0.6rem] text-muted">{code}</span>;
  return (
    <Link to={m.route} className="inline-flex items-center gap-0.5 rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[0.6rem] text-ink-2 transition-colors hover:bg-brand-soft hover:text-brand">
      {code} <ArrowUpRight size={9} />
    </Link>
  );
}

export default function ProjectCharter() {
  const covered = sections.filter((s) => s.state.startsWith("Đã có")).length;
  const newOnes = sections.filter((s) => s.state === "Mới bổ sung").length;

  return (
    <div>
      <PageHeader
        code="M29"
        title="Đề án Trung tâm điều hành"
        description="Bản đề xuất 1.0 (26/11/2026) cho hệ thống quản trị và điều hành vận hành tập trung của Ụm Bò Milk và Bối Bối — 12 phân hệ, kiến trúc tích hợp, lộ trình 5 giai đoạn và ma trận kiểm soát trước triển khai."
        badges={<><ToneChip label="Bản đề xuất · chưa chốt phạm vi" tone="warn" dot /><ToneChip label="2 thương hiệu" tone="brand" /></>}
        actions={
          <button className="btn btn-sm" onClick={() => window.print()}><FileText size={13} /> In / xuất PDF</button>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Phân hệ nghiệp vụ" value="12" sub="theo đề án v1.0" icon={ClipboardList} tone="brand" />
        <KpiCard index={1} label="Đã có trong bản dựng" value={`${covered}/12`} sub={`${newOnes} phân hệ mới bổ sung`} icon={CheckCircle2} tone="ok" />
        <KpiCard index={2} label="Thương hiệu vận hành" value="2" sub="Ụm Bò Milk · Bối Bối" icon={Building2} tone="violet" />
        <KpiCard index={3} label="Rủi ro cần kiểm soát" value={String(risks.length)} sub="trước khi chốt phạm vi" icon={ShieldAlert} tone="warn" />
      </div>

      {/* nguyên tắc */}
      <Card className="mt-3 overflow-hidden">
        <div className="grid gap-4 p-5 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <Target size={16} className="text-brand" />
              <h2 className="font-display text-[1rem] font-semibold text-ink">Nguyên tắc triển khai</h2>
            </div>
            <p className="mt-2 border-l-2 border-brand pl-3 text-[0.86rem] font-medium leading-relaxed text-ink">
              Không bắt đầu bằng câu hỏi “phần mềm cần có những chức năng gì”, mà bằng câu hỏi
              “doanh nghiệp đang có những vấn đề vận hành nào cần giải quyết”.
            </p>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-muted">
              Từ BRD, bộ phận kỹ thuật mới chuyển hóa thành SRS, thiết kế cơ sở dữ liệu, kiến trúc API và tiêu chí nghiệm thu.
              Tách riêng hai bước để tránh phát triển xong nhưng không đúng nhu cầu vận hành.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["GHI NHẬN", "PHÂN TÍCH", "GIÁM SÁT", "CẢNH BÁO", "PHÂN CÔNG", "THEO DÕI XỬ LÝ", "BÁO CÁO"].map((s) => (
                <span key={s} className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[0.58rem] font-semibold tracking-wide text-ink-2">{s}</span>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 p-3.5">
            <p className="text-[0.62rem] uppercase tracking-wider text-muted">Mục tiêu cuối cùng</p>
            <p className="mt-1 text-[0.8rem] font-medium leading-snug text-ink">
              Hệ thống phát hiện vấn đề <span className="text-brand">trước khi</span> ban quản trị phải chủ động đi tìm vấn đề.
            </p>
            <div className="mt-3 space-y-1.5 text-[0.68rem] text-muted">
              <p className="flex items-start gap-1.5"><CheckCircle2 size={12} className="mt-0.5 shrink-0 text-ok" /> Tập trung dữ liệu về một nền tảng.</p>
              <p className="flex items-start gap-1.5"><CheckCircle2 size={12} className="mt-0.5 shrink-0 text-ok" /> Tự động hóa việc lặp lại, giảm thao tác thủ công.</p>
              <p className="flex items-start gap-1.5"><CheckCircle2 size={12} className="mt-0.5 shrink-0 text-ok" /> Phát hiện bất thường và theo dõi hiệu suất.</p>
            </div>
          </div>
        </div>
      </Card>

      {/* 12 phân hệ */}
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-surface-3 text-[0.62rem] font-bold text-muted">III</span>
          <div>
            <h2 className="font-display text-[1rem] font-semibold text-ink">12 phân hệ chức năng</h2>
            <p className="text-[0.68rem] text-muted">Mỗi phân hệ ánh xạ tới phân hệ đang vận hành trong bản dựng</p>
          </div>
        </div>
        <span className="text-[0.65rem] text-muted">{sections.length} phân hệ</span>
      </div>

      <div className="mt-2.5 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {sections.map((s) => (
          <Card key={s.n} className="flex h-full flex-col p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-3 font-mono text-[0.7rem] font-bold text-muted">{s.n}</span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[0.8rem] font-semibold leading-tight text-ink">{s.title}</h3>
                
              </div>
              <ToneChip label={s.state} tone={s.tone} dot />
            </div>
            <ul className="mt-2 flex-1 space-y-1 text-[0.66rem] leading-snug text-ink-2">
              {s.bullets.map((b) => (
                <li key={b} className="flex gap-1.5"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand/60" />{b}</li>
              ))}
            </ul>
            <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-line pt-2">
              <span className="text-[0.58rem] uppercase tracking-wide text-muted">Phân hệ</span>
              {s.modules.map((c) => <ModuleLink key={c} code={c} />)}
            </div>
          </Card>
        ))}
      </div>

      {/* kiến trúc */}
      <div className="mt-4 grid gap-3 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader title="Kiến trúc tổng thể đề xuất" subtitle="Luồng tích hợp dữ liệu và điều hành tập trung" icon={Network} right={<ToneChip label="Định hướng" tone="slate" />} />
          <div className="space-y-1.5 px-4 pb-4">
            {architecture.map((a, i) => {
              const Icon = a.icon;
              return (
                <div key={a.title}>
                  <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2 p-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `var(--${a.tone}-soft)`, color: `var(--${a.tone})` }}>
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[0.74rem] font-semibold text-ink">{a.title}</p>
                      <p className="mt-0.5 text-[0.64rem] leading-snug text-muted">{a.detail}</p>
                    </div>
                    <span className="ml-auto shrink-0 font-mono text-[0.55rem] text-muted">L{i + 1}</span>
                  </div>
                  {i < architecture.length - 1 && <div className="flex justify-center py-0.5 text-muted"><ArrowDown size={13} /></div>}
                </div>
              );
            })}
            <p className="pt-1 text-[0.6rem] leading-snug text-muted">
              Sơ đồ mang tính định hướng, chưa phải kiến trúc kỹ thuật đã xác nhận. Luồng ghi ngược về nền tảng gốc cần kiểm tra quyền API,
              phân quyền và quy tắc chống trùng.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Lộ trình 5 giai đoạn" subtitle="Trạng thái thực tế của bản dựng hiện tại" icon={Route} />
          <div className="space-y-2 px-4 pb-4">
            {phases.map((p) => (
              <div key={p.n} className="rounded-xl border border-line bg-surface-2 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-surface-3 text-[0.58rem] font-bold text-muted">{p.n}</span>
                  <span className="min-w-0 flex-1 text-[0.74rem] font-semibold text-ink">{p.name}</span>
                  <ToneChip label={p.state} tone={p.tone} />
                </div>
                <p className="mt-1 pl-7 text-[0.63rem] leading-snug text-muted">{p.detail}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* rủi ro */}
      <Card className="mt-3">
        <CardHeader
          title="Những vấn đề cần kiểm soát trước khi triển khai"
          subtitle="Các cấu phần cần thiết để Trung tâm điều hành có khả năng điều hành, không chỉ là trang tổng hợp báo cáo"
          icon={ShieldAlert}
          right={<ToneChip label={`${risks.length} rủi ro`} tone="danger" />}
        />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Rủi ro</th><th>Yêu cầu kiểm soát</th><th>Chủ trì</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {risks.map((r, i) => (
                <tr key={r.risk}>
                  <td className="font-medium text-ink">{r.risk}</td>
                  <td className="text-[0.7rem] text-ink-2">{r.control}</td>
                  <td className="whitespace-nowrap text-[0.68rem] text-muted">{r.owner}</td>
                  <td><ToneChip label={i < 5 ? "Đã có cơ chế" : "Cần xác minh"} tone={i < 5 ? "ok" : "warn"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* BRD + ví dụ */}
      <div className="mt-3 grid gap-3 xl:grid-cols-[1fr_1.05fr]">
        <Card>
          <CardHeader title="Khung tài liệu nghiệp vụ (BRD)" subtitle="16 hạng mục bắt buộc cho mỗi chức năng" icon={ClipboardList} right={<ToneChip label="Cần bổ sung" tone="warn" />} />
          <div className="grid gap-1.5 px-4 pb-4 sm:grid-cols-2">
            {brdItems.map(([k, v], i) => (
              <div key={k} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-2 py-1.5">
                <span className="mt-0.5 w-5 shrink-0 font-mono text-[0.55rem] text-muted">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <p className="text-[0.68rem] font-semibold text-ink">{k}</p>
                  <p className="text-[0.58rem] leading-snug text-muted">{v}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-line bg-warn-soft px-4 py-2 text-[0.62rem] leading-snug text-warn">
            Không chỉ liệt kê tên chức năng — phải mô tả cả tình huống đúng quy trình và tình huống phát sinh ngoài quy trình.
          </div>
        </Card>

        <Card>
          <CardHeader title="Ví dụ: AI phát hiện nhân viên bán hàng bỏ sót tin nhắn" subtitle="Luồng cảnh báo tăng cấp đã cài đặt trong M04" icon={ScrollText} />
          <div className="px-4 pb-4">
            <Timeline items={exampleFlow} />
            <div className="mt-2 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.62rem] leading-snug text-info">
              Mốc thời gian chỉ là ví dụ — bộ phận phụ trách cần đề xuất thời gian phù hợp thực tế. Việc gắn thẻ Zalo cần xác minh khả năng tích hợp
              trước khi cam kết.
            </div>
          </div>
        </Card>
      </div>

      {/* phân công */}
      <Card className="mt-3">
        <CardHeader title="Phân công xây dựng yêu cầu dự án" subtitle="Theo đề án mục VI" icon={Users} />
        <div className="grid gap-2.5 px-4 pb-4 md:grid-cols-3">
          {[
            { who: "Nguyễn Thế Hùng", role: "Nghiệp vụ vận hành", tone: "brand", items: ["Rà soát quy trình kinh doanh hiện tại", "Tổng hợp yêu cầu bán hàng, kho, vận chuyển, kế toán", "Xác định điểm nghẽn và việc cần tự động hóa", "Đề xuất chức năng quản lý & điều hành"] },
            { who: "Ụm Bò Milk HR", role: "Nhân sự & KPI", tone: "violet", items: ["Yêu cầu nhân sự và giám sát hiệu suất", "Quy trình cảnh báo, xử lý, phân cấp trách nhiệm", "Tiêu chí đánh giá nhân viên và KPI", "Ma trận phân quyền theo vị trí"] },
            { who: "Bộ phận kỹ thuật", role: "Kiến trúc & tích hợp", tone: "info", items: ["Đánh giá khả năng tích hợp nền tảng ngoài", "Xác định giới hạn API và quyền dữ liệu", "Kiến trúc tổng thể hệ thống", "Chuyển BRD thành SRS, DB, API, tiêu chí nghiệm thu"] },
          ].map((g) => (
            <div key={g.who} className="rounded-xl border border-line bg-surface-2 p-3">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full text-[0.7rem] font-bold text-white" style={{ background: `var(--${g.tone})` }}>{g.who.slice(0, 1)}</span>
                <div>
                  <p className="text-[0.74rem] font-semibold text-ink">{g.who}</p>
                  <p className="text-[0.6rem] text-muted">{g.role}</p>
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-[0.64rem] leading-snug text-ink-2">
                {g.items.map((it) => <li key={it} className="flex gap-1.5"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand/60" />{it}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[0.66rem] text-muted">
        <ArrowRight size={13} className="text-brand" />
        <span>
          Trạng thái tài liệu: <span className="font-medium text-ink-2">bản đề xuất để các bộ phận bổ sung và thống nhất yêu cầu.</span>{" "}
          Chức năng phụ thuộc nền tảng ngoài, mốc cảnh báo và lộ trình cần xác minh trước khi chốt phạm vi phát triển.
        </span>
        <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[0.6rem] font-semibold", "bg-surface-3 text-muted")}>v1.0 · 26/11/2026</span>
      </div>
    </div>
  );
}
