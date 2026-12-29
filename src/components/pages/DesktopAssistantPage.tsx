import React, { useState } from 'react';
import {
  AlarmClock,
  CalendarDays,
  CheckSquare,
  Code2,
  Copy,
  FileText,
  Lock,
  MessageCircle,
  Moon,
  PhoneCall,
  Pin,
  Plus,
  Power,
  ScanSearch,
  Send,
  ShieldCheck,
  Smartphone,
  Square,
  Terminal,
  Trash2,
  Tv,
  Volume2,
} from 'lucide-react';
import type {
  AlarmItem,
  AndroidAppEntry,
  EllaConfig,
  IncomingCallState,
  NoteItem,
  PermissionActionRequest,
  ScheduleEvent,
  TaskItem,
} from '../../types';
import { ZORIN_ALLOWED_APPS } from '../../data/defaults';
import {
  ANDROID_9_KOTLIN_BRIDGE_SNIPPET,
  ANDROID_9_MANIFEST_SNIPPET,
  ANDROID_APPS_CATALOG,
  hasNativeAndroidBridge,
  isAndroidDevice,
  isAndroidTVDevice,
} from '../../utils/androidBridge';

type HubTab = 'apps' | 'comms' | 'notes' | 'alarms';

interface DesktopAssistantPageProps {
  config: EllaConfig;
  notes: NoteItem[];
  alarms: AlarmItem[];
  tasks: TaskItem[];
  schedule: ScheduleEvent[];
  incomingCall: IncomingCallState | null;
  onChangeConfig: (patch: Partial<EllaConfig>) => void;
  onRequestPermission: (req: Omit<PermissionActionRequest, 'id'>) => void;
  onLaunchAndroidApp: (app: AndroidAppEntry) => void;
  onSendCrossMessage: (params: {
    platform: 'WhatsApp' | 'SMS' | 'Telegram' | 'Email';
    recipient: string;
    body: string;
  }) => void;
  onLockDevice: () => void;
  onOpenCircleSearch: () => void;
  onEnterSleep: () => void;
  onShutdownSession: () => void;
  onAddNote: (title: string, content: string) => void;
  onTogglePinNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onAddAlarm: (time24: string, label: string, repeat: AlarmItem['repeat']) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onTestRingAlarm: (alarm: AlarmItem) => void;
  onAddTask: (title: string, dueTime?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddSchedule: (title: string, date: string, time: string) => void;
  onDeleteSchedule: (id: string) => void;
  onSimulateIncomingCall: (callerName: string, platform: IncomingCallState['platform']) => void;
  onSpeakText: (text: string) => void;
  onLaunchZorinApp: (appName: string, command: string) => void;
  onCopy: (text: string) => void;
}

export const DesktopAssistantPage: React.FC<DesktopAssistantPageProps> = ({
  config,
  notes,
  alarms,
  tasks,
  schedule,
  incomingCall,
  onChangeConfig,
  onRequestPermission,
  onLaunchAndroidApp,
  onSendCrossMessage,
  onLockDevice,
  onOpenCircleSearch,
  onEnterSleep,
  onShutdownSession,
  onAddNote,
  onTogglePinNote,
  onDeleteNote,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onTestRingAlarm,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddSchedule,
  onDeleteSchedule,
  onSimulateIncomingCall,
  onSpeakText,
  onLaunchZorinApp,
  onCopy,
}) => {
  const [tab, setTab] = useState<HubTab>('apps');
  const [showNativeCode, setShowNativeCode] = useState(false);

  // Comms state
  const [msgPlatform, setMsgPlatform] = useState<'WhatsApp' | 'SMS' | 'Telegram' | 'Email'>('WhatsApp');
  const [msgRecipient, setMsgRecipient] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [simCaller, setSimCaller] = useState('Mom');
  const [simPlatform, setSimPlatform] = useState<IncomingCallState['platform']>('Phone');

  // Notes / Tasks / Schedule state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTime, setTaskTime] = useState('');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedTime, setSchedTime] = useState('15:00');

  // Alarms state
  const [alarmTime, setAlarmTime] = useState('07:30');
  const [alarmLabel, setAlarmLabel] = useState('Morning Wake Up');
  const [alarmRepeat, setAlarmRepeat] = useState<AlarmItem['repeat']>('Daily');

  const tvDetected = isAndroidTVDevice();
  const androidDetected = isAndroidDevice();
  const nativeBridge = hasNativeAndroidBridge();

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            {tvDetected ? <Tv className="w-5 h-5 text-sky-300" /> : <Smartphone className="w-5 h-5 text-sky-300" />}
            Android 9+ &amp; Offline Assistant Hub
          </h2>
          <p className="text-[11px] sm:text-xs text-white/65">
            {nativeBridge
              ? 'Native Android 9+ APK Bridge connected · '
              : androidDetected
                ? 'Android PWA Mode · '
                : 'Cross-Platform PWA & Android TV Ready · '}
            Alarms, Notes, Tasks, Schedule &amp; Call Handler work 100% offline
          </p>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-1 bg-black/25 border border-white/15 rounded-2xl p-1">
          {(
            [
              { id: 'apps', label: 'Apps & Lock', icon: Smartphone },
              { id: 'comms', label: 'Messages & Calls', icon: MessageCircle },
              { id: 'notes', label: 'Notes & Plan', icon: FileText },
              { id: 'alarms', label: 'Alarms & Power', icon: AlarmClock },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors min-h-[36px] ${
                tab === id ? 'accent-bg text-white shadow' : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-4 sm:p-5 space-y-5">
        {tab === 'apps' && (
          <>
            {/* Quick Protected System Actions */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={onOpenCircleSearch}
                className="p-3.5 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-300/30 text-left cursor-pointer transition-all min-h-[76px]"
              >
                <ScanSearch className="w-5 h-5 text-sky-200 mb-1.5" />
                <p className="text-xs sm:text-sm font-semibold text-white">Circle to Search</p>
                <p className="text-[11px] text-white/65">Analyze &amp; summarize screen</p>
              </button>

              <button
                type="button"
                onClick={() =>
                  onRequestPermission({
                    kind: 'lock-device',
                    title: 'Lock Device Screen',
                    description:
                      'Ella is requesting permission to execute a system-level device lock command. Authentication is required.',
                    targetLabel: 'Lock Device',
                    requiresAuth: true,
                    details: [
                      { label: 'Target', value: nativeBridge ? 'Android 9+ Device Lock' : 'Ella Lock Screen Overlay' },
                      { label: 'Auth Method', value: 'Security PIN / Device Biometric' },
                    ],
                    onApprove: onLockDevice,
                  })
                }
                className="p-3.5 rounded-2xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-300/30 text-left cursor-pointer transition-all min-h-[76px]"
              >
                <Lock className="w-5 h-5 text-amber-200 mb-1.5" />
                <p className="text-xs sm:text-sm font-semibold text-white">Lock Device</p>
                <p className="text-[11px] text-white/65">PIN / Biometric protected</p>
              </button>

              <button
                type="button"
                onClick={onEnterSleep}
                className="p-3.5 rounded-2xl bg-indigo-500/18 hover:bg-indigo-500/28 border border-indigo-300/30 text-left cursor-pointer transition-all min-h-[76px]"
              >
                <Moon className="w-5 h-5 text-indigo-200 mb-1.5" />
                <p className="text-xs sm:text-sm font-semibold text-white">Offline Sleep</p>
                <p className="text-[11px] text-white/65">Pause listeners &amp; save power</p>
              </button>

              <button
                type="button"
                onClick={onShutdownSession}
                className="p-3.5 rounded-2xl bg-rose-500/18 hover:bg-rose-500/28 border border-rose-300/30 text-left cursor-pointer transition-all min-h-[76px]"
              >
                <Power className="w-5 h-5 text-rose-200 mb-1.5" />
                <p className="text-xs sm:text-sm font-semibold text-white">Shutdown Ella</p>
                <p className="text-[11px] text-white/65">Or say &ldquo;Goodbye Ella&rdquo;</p>
              </button>
            </section>

            {/* Installed Android & Android TV Apps */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  Launch Android &amp; Android TV Apps (Permission-Gated)
                </h3>
                <span className="text-[11px] text-white/60">Android 9+ (API 28)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {ANDROID_APPS_CATALOG.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() =>
                      onRequestPermission({
                        kind: 'launch-app',
                        title: `Open ${app.name}?`,
                        description: `Allow Ella to launch ${app.name} on your device?`,
                        targetLabel: app.name,
                        requiresAuth: false,
                        details: [
                          { label: 'Package', value: app.packageName },
                          { label: 'Category', value: app.category },
                          { label: 'Android TV', value: app.tvSupported ? 'Supported' : 'Mobile Only' },
                        ],
                        onApprove: () => onLaunchAndroidApp(app),
                      })
                    }
                    className="p-3 rounded-2xl bg-black/28 hover:bg-white/14 border border-white/14 text-left cursor-pointer transition-all flex flex-col justify-between gap-2 min-h-[82px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">{app.name}</span>
                      {app.tvSupported && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/25 text-[9.5px] text-sky-200 shrink-0">
                          TV
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] font-mono-tabular text-white/55 truncate">{app.packageName}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Zorin OS Desktop Legacy Commands */}
            <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/70 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                Zorin OS / Linux Desktop Quick Actions
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ZORIN_ALLOWED_APPS.slice(0, 3).map((z) => (
                  <div
                    key={z.name}
                    className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{z.name}</p>
                      <p className="text-[10.5px] font-mono-tabular text-white/55 truncate">{z.command}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunchZorinApp(z.name, z.command)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/22 text-[11px] text-white cursor-pointer shrink-0"
                    >
                      Run
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'comms' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Cross-Platform Message Composer */}
            <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-sky-300" />
                Compose &amp; Send Message (Explicit Permission)
              </h3>

              <div className="grid grid-cols-4 gap-1.5">
                {(['WhatsApp', 'SMS', 'Telegram', 'Email'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setMsgPlatform(plat)}
                    className={`py-2 rounded-xl text-xs font-medium cursor-pointer border min-h-[38px] ${
                      msgPlatform === plat
                        ? 'accent-bg border-white/30 text-white'
                        : 'bg-white/8 border-white/12 text-white/75 hover:text-white'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={msgRecipient}
                onChange={(e) => setMsgRecipient(e.target.value)}
                placeholder={msgPlatform === 'Email' ? 'Recipient email...' : 'Phone number or contact name...'}
                className="w-full bg-black/35 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-sky-400"
              />
              <textarea
                rows={3}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder={`Write your ${msgPlatform} message...`}
                className="w-full bg-black/35 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-sky-400 resize-none"
              />

              <button
                type="button"
                disabled={!msgBody.trim()}
                onClick={() =>
                  onRequestPermission({
                    kind: 'send-message',
                    title: `Send ${msgPlatform} Message?`,
                    description: `Confirm sending this message via ${msgPlatform}. Ella never sends messages without explicit approval.`,
                    targetLabel: `Send via ${msgPlatform}`,
                    requiresAuth: false,
                    details: [
                      { label: 'Platform', value: msgPlatform },
                      { label: 'Recipient', value: msgRecipient.trim() || 'Choose in app' },
                      { label: 'Message', value: msgBody.trim() },
                    ],
                    onApprove: () => {
                      onSendCrossMessage({
                        platform: msgPlatform,
                        recipient: msgRecipient.trim(),
                        body: msgBody.trim(),
                      });
                      setMsgBody('');
                    },
                  })
                }
                className="w-full py-2.5 rounded-xl accent-bg hover:brightness-110 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Request Permission &amp; Send
              </button>
            </section>

            {/* Offline Incoming Call Handler */}
            <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-emerald-300" />
                Offline Incoming Call Assistant
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">
                Answer or decline incoming calls completely offline — say{' '}
                <code className="text-sky-200">&ldquo;Answer call&rdquo;</code> or{' '}
                <code className="text-sky-200">&ldquo;ফোন ধরো&rdquo;</code>, or use the call controls when ringing.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={simCaller}
                  onChange={(e) => setSimCaller(e.target.value)}
                  placeholder="Caller name..."
                  className="bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <select
                  value={simPlatform}
                  onChange={(e) => setSimPlatform(e.target.value as IncomingCallState['platform'])}
                  className="bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                >
                  <option value="Phone" className="bg-slate-900">Phone Call</option>
                  <option value="WhatsApp" className="bg-slate-900">WhatsApp Call</option>
                  <option value="Telegram" className="bg-slate-900">Telegram Call</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => onSimulateIncomingCall(simCaller || 'Unknown Caller', simPlatform)}
                className="w-full py-2.5 rounded-xl bg-emerald-500/80 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {incomingCall?.status === 'ringing' ? 'Ringing Now...' : 'Test Offline Incoming Call'}
              </button>

              <p className="text-[11px] text-white/55">
                On Android 9+ APK builds, <code className="text-sky-200">TelecomManager.acceptRingingCall()</code> connects directly with zero network required.
              </p>
            </section>
          </div>
        )}

        {tab === 'notes' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Offline Notes */}
            <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-300" />
                  Offline Notes ({notes.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    onSpeakText(
                      notes.length
                        ? `You have ${notes.length} notes. Latest: ${notes[0].title}. ${notes[0].content}`
                        : 'You have no saved notes yet.'
                    )
                  }
                  className="text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Read Aloud
                </button>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Write an offline note..."
                  className="w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none resize-none"
                />
                <button
                  type="button"
                  disabled={!noteBody.trim()}
                  onClick={() => {
                    onAddNote(noteTitle.trim() || noteBody.trim().slice(0, 32), noteBody.trim());
                    setNoteTitle('');
                    setNoteBody('');
                  }}
                  className="px-4 py-2 rounded-xl accent-bg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Offline Note
                </button>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto ella-scroll pr-1">
                {notes.map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-white">{n.title}</p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePinNote(n.id)}
                          className={`p-1 rounded cursor-pointer ${n.pinned ? 'text-amber-300' : 'text-white/45 hover:text-white'}`}
                          aria-label="Pin note"
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          className="p-1 rounded text-white/45 hover:text-rose-300 cursor-pointer"
                          aria-label="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-white/75 whitespace-pre-wrap">{n.content}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Offline Tasks & Schedule */}
            <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-300" />
                  Tasks &amp; Daily Plan (Offline)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const openTasks = tasks.filter((t) => !t.completed);
                    onSpeakText(
                      `You have ${openTasks.length} pending tasks and ${schedule.length} scheduled events today.`
                    );
                  }}
                  className="text-xs text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Daily Briefing
                </button>
              </div>

              {/* Add Task */}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="New task..."
                  className="flex-1 min-w-[140px] bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="time"
                  value={taskTime}
                  onChange={(e) => setTaskTime(e.target.value)}
                  className="bg-black/35 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!taskTitle.trim()}
                  onClick={() => {
                    onAddTask(taskTitle.trim(), taskTime || undefined);
                    setTaskTitle('');
                  }}
                  className="px-3 py-2 rounded-xl accent-bg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  Add Task
                </button>
              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto ella-scroll">
                {tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {t.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-white/55 shrink-0" />
                      )}
                      <span
                        className={`text-xs truncate ${
                          t.completed ? 'line-through text-white/45' : 'text-white/90'
                        }`}
                      >
                        {t.title} {t.dueTime ? `· ${t.dueTime}` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      className="text-white/45 hover:text-rose-300 cursor-pointer"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Schedule */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <p className="text-xs font-semibold text-white/80">Schedule / Plan</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={schedTitle}
                    onChange={(e) => setSchedTitle(e.target.value)}
                    placeholder="Event or plan..."
                    className="flex-1 min-w-[140px] bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                  <input
                    type="time"
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="bg-black/35 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!schedTitle.trim()}
                    onClick={() => {
                      onAddSchedule(schedTitle.trim(), new Date().toISOString().slice(0, 10), schedTime);
                      setSchedTitle('');
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-500/80 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    Plan
                  </button>
                </div>
                <div className="space-y-1.5 max-h-32 overflow-y-auto ella-scroll">
                  {schedule.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10"
                    >
                      <span className="text-xs text-white/90 truncate">
                        <strong className="text-sky-200 font-mono-tabular mr-2">{ev.time}</strong>
                        {ev.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSchedule(ev.id)}
                        className="text-white/45 hover:text-rose-300 cursor-pointer"
                        aria-label="Delete schedule event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === 'alarms' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Offline Alarms */}
              <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <AlarmClock className="w-4 h-4 text-amber-300" />
                  Offline Alarms
                </h3>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="time"
                    value={alarmTime}
                    onChange={(e) => setAlarmTime(e.target.value)}
                    className="col-span-4 bg-black/35 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={alarmLabel}
                    onChange={(e) => setAlarmLabel(e.target.value)}
                    placeholder="Alarm label..."
                    className="col-span-5 bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={alarmRepeat}
                    onChange={(e) => setAlarmRepeat(e.target.value as AlarmItem['repeat'])}
                    className="col-span-3 bg-black/35 border border-white/15 rounded-xl px-2 py-2 text-xs text-white"
                  >
                    <option value="Once" className="bg-slate-900">Once</option>
                    <option value="Daily" className="bg-slate-900">Daily</option>
                    <option value="Weekdays" className="bg-slate-900">Weekdays</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => onAddAlarm(alarmTime, alarmLabel || 'Ella Alarm', alarmRepeat)}
                  className="w-full py-2.5 rounded-xl accent-bg text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Offline Alarm
                </button>

                <div className="space-y-2 max-h-56 overflow-y-auto ella-scroll">
                  {alarms.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10"
                    >
                      <div>
                        <p className="font-display text-lg font-semibold tabular-nums text-white leading-none">
                          {a.time24}
                        </p>
                        <p className="text-[11px] text-white/65 mt-1">
                          {a.label} · {a.repeat}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onTestRingAlarm(a)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-white cursor-pointer"
                        >
                          Test Ring
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={a.enabled}
                          onClick={() => onToggleAlarm(a.id)}
                          className={`w-10 h-5 rounded-full relative cursor-pointer ${
                            a.enabled ? 'accent-bg' : 'bg-white/20'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                              a.enabled ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAlarm(a.id)}
                          className="text-white/45 hover:text-rose-300 cursor-pointer"
                          aria-label="Delete alarm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Power Management, Android TV D-Pad & Security PIN */}
              <section className="p-4 rounded-2xl bg-black/25 border border-white/12 space-y-3.5">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Moon className="w-4 h-4 text-indigo-300" />
                  Power, Security &amp; Android TV Controls
                </h3>

                <label className="block">
                  <span className="text-xs text-white/75">Idle Auto-Sleep Timer (Battery Saver)</span>
                  <select
                    value={config.idleSleepMinutes ?? 5}
                    onChange={(e) => onChangeConfig({ idleSleepMinutes: Number(e.target.value) })}
                    className="mt-1 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value={1} className="bg-slate-900">1 minute idle</option>
                    <option value={3} className="bg-slate-900">3 minutes idle</option>
                    <option value={5} className="bg-slate-900">5 minutes idle (Recommended)</option>
                    <option value={10} className="bg-slate-900">10 minutes idle</option>
                    <option value={0} className="bg-slate-900">Disabled</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs text-white/75">Android TV D-Pad / 10-Foot Mode</span>
                  <select
                    value={config.tvMode ?? 'auto'}
                    onChange={(e) =>
                      onChangeConfig({ tvMode: e.target.value as 'auto' | 'on' | 'off' })
                    }
                    className="mt-1 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="auto" className="bg-slate-900">Auto-detect Android TV &amp; Remote</option>
                    <option value="on" className="bg-slate-900">Force Android TV D-Pad Focus Mode</option>
                    <option value="off" className="bg-slate-900">Standard Touch / Pointer Mode</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs text-white/75">Device Lock Security PIN</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={config.securityPin ?? '1234'}
                    onChange={(e) => onChangeConfig({ securityPin: e.target.value || '1234' })}
                    className="mt-1 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowNativeCode((v) => !v)}
                  className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  {showNativeCode ? 'Hide Android 9+ Native APK Bridge' : 'View Android 9+ (API 28) Native Kotlin Bridge'}
                </button>
              </section>
            </div>

            {showNativeCode && (
              <section className="p-4 rounded-2xl bg-black/35 border border-white/15 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-white">
                    Android 9+ (minSdkVersion 28) &amp; Android TV Leanback Bridge
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCopy(ANDROID_9_MANIFEST_SNIPPET)}
                      className="text-[11px] text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy Manifest
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopy(ANDROID_9_KOTLIN_BRIDGE_SNIPPET)}
                      className="text-[11px] text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy Kotlin
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-black/50 text-[11px] font-mono-tabular text-sky-100 overflow-x-auto max-h-52">
                  {ANDROID_9_KOTLIN_BRIDGE_SNIPPET}
                </pre>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
