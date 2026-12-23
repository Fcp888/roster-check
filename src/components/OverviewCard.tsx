import { ChevronRight, Play, RotateCcw, Undo2 } from "lucide-react";
import { percent } from "../lib/outputs";
import type { CheckerController } from "../hooks/useCheckerSession";

export function OverviewCard({ c }: { c: CheckerController }) {
  const {
    t,
    session,
    people,
    missing,
    data,
    pending,
    groups,
    group,
    setGroup,
  } = c;

  const historyButtons = (
    <>
      <button className="plain" disabled={!c.history.length} onClick={c.undo}>
        <Undo2 />
        {t("撤销", "Undo")}
      </button>
      <button
        className="plain"
        disabled={!c.active && !c.history.length}
        onClick={() => c.setPanel("reset")}
      >
        <RotateCcw />
        {t("重置", "Reset")}
      </button>
    </>
  );

  if (!c.active) {
    return (
      <>
        <section className="hero">
          <div>
            <h1>{t("收件核对台", "Submission checker")}</h1>
            <p>
              {t(
                "对照名单核查文件，找出未交、重复和异常项，一键重命名打包。",
                "Check submissions against a roster, resolve issues and export a renamed ZIP.",
              )}
            </p>
            <div className="actions">
              <button className="primary" onClick={c.loadDemo}>
                <Play fill="currentColor" />
                {t("体验示例数据", "Try demo data")}
              </button>
              <small>{t("32 人模拟班级", "32 sample students")}</small>
            </div>
            <div className="hero-steps" aria-label={t("使用流程", "Workflow")}>
              <span>{t("01 导入名单", "01 Add roster")}</span>
              <ChevronRight aria-hidden="true" />
              <span>{t("02 放入收件文件", "02 Add files")}</span>
              <ChevronRight aria-hidden="true" />
              <span>
                {t("03 标出未交 / 重复 / 异常", "03 Spot missing & issues")}
              </span>
            </div>
          </div>
          <img className="illustration" src="./folder.svg" alt="" />
        </section>
        {c.history.length > 0 && (
          <div className="actions">{historyButtons}</div>
        )}
      </>
    );
  }

  const metrics = [
    [t("名单人数", "Members"), people.length],
    [t("已提交", "Received"), people.length - missing.length],
    [t("未交", "Missing"), missing.length],
    [
      t("重复提交", "Duplicates"),
      data.people.filter((p) => p.submissions.length > 1).length,
    ],
    [t("待确认文件", "Review files"), pending],
  ] as const;

  return (
    <section className="summary card">
      <div className="line">
        <h2>
          {t("收件概览", "Overview")}
          {session.demo && (
            <span className="tag c1">{t("示例模式", "Demo")}</span>
          )}
        </h2>
        <div className="actions">{historyButtons}</div>
      </div>
      <div className="metrics">
        {metrics.map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <progress
        max={people.length || 1}
        value={people.length - missing.length}
        aria-label={t("总提交进度", "Overall progress")}
      />
      {groups.size > 1 && (
        <div
          className="group-bars"
          role="group"
          aria-label={t("按分组筛选", "Filter by group")}
        >
          {Array.from(groups, ([key, g]) => (
            <button
              key={key}
              title={g.group}
              aria-pressed={group === key}
              onClick={() => setGroup(group === key ? undefined : key)}
            >
              <span>{g.group}</span>
              <progress max={g.total} value={g.received} aria-hidden="true" />
              <small>
                {g.received}/{g.total}
              </small>
              <strong>{percent(g.rate)}</strong>
            </button>
          ))}
        </div>
      )}
      {!session.table && session.files.length > 0 && (
        <div className="next-step">
          <span>
            {t(
              `已添加 ${session.files.length} 份文件，下一步：在「01 导入名单」上传或粘贴名单即可匹配归属。`,
              `${session.files.length} files added. Next: upload or paste a roster in step 01 to match owners.`,
            )}
          </span>
          <button type="button" onClick={() => c.rosterRef.current?.click()}>
            {t("导入名单", "Choose roster")}
            <ChevronRight />
          </button>
        </div>
      )}
      {!!session.table && !session.files.length && (
        <div className="next-step">
          <span>
            {t(
              `名单已就绪（${people.length} 人），下一步：在「02 添加收件文件」拖入或选择文件 / 文件夹即可自动核对。`,
              `Roster ready (${people.length} members). Next: add submission files or folders in step 02.`,
            )}
          </span>
          <button type="button" onClick={() => c.filesRef.current?.click()}>
            {t("添加文件", "Add files")}
            <ChevronRight />
          </button>
        </div>
      )}
      {pending > 0 && (
        <div className="next-step">
          <span>
            {t(
              `有 ${pending} 份文件待人工确认（同名、冲突或近似拼写），确认后再发送催交通知更稳妥。`,
              `${pending} files need manual review before sending reminders.`,
            )}
          </span>
          <button type="button" onClick={c.jumpToReview}>
            {t("去确认", "Review now")}
            <ChevronRight />
          </button>
        </div>
      )}
      {session.demo && (
        <small className="skip">
          {t(
            "导入自己的名单或文件会退出示例模式，清除示例数据。",
            "Adding your own roster or files replaces the demo.",
          )}
        </small>
      )}
    </section>
  );
}
