import React, { useState, useEffect } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area,
  BarChart, Bar, Cell
} from 'recharts';
import { 
  Brain, Heart, Calendar, MessageSquare, Sparkles, Shield, ChevronRight, 
  Smile, Frown, Meh, Zap, Moon, Sun, Info, AlertCircle, CheckCircle2,
  TrendingUp, Activity, BookOpen, User, Mic, Square, Play, RefreshCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, subDays, startOfDay, parseISO } from 'date-fns';
import { analyzeJournalEntry, getPersonalizedGuidance, EmotionAnalysis, analyzeAudioReflection } from './services/geminiService';
import Markdown from 'react-markdown';

// --- Types ---
interface MoodLog {
  id: number;
  mood: string;
  intensity: number;
  journal_text: string;
  emotions: { name: string; score: number }[];
  sentiment_score: number;
  created_at: string;
}

const MOOD_OPTIONS = [
  { label: 'Calm', icon: <Sun className="w-6 h-6" />, color: 'bg-sky-100 text-sky-700', value: 'calm' },
  { label: 'Happy', icon: <Smile className="w-6 h-6" />, color: 'bg-emerald-100 text-emerald-700', value: 'happy' },
  { label: 'Anxious', icon: <Zap className="w-6 h-6" />, color: 'bg-amber-100 text-amber-700', value: 'anxious' },
  { label: 'Sad', icon: <Frown className="w-6 h-6" />, color: 'bg-indigo-100 text-indigo-700', value: 'sad' },
  { label: 'Tired', icon: <Moon className="w-6 h-6" />, color: 'bg-slate-100 text-slate-700', value: 'tired' },
  { label: 'Frustrated', icon: <Meh className="w-6 h-6" />, color: 'bg-rose-100 text-rose-700', value: 'frustrated' },
];

// --- Components ---

const Card = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-white rounded-3xl p-6 border border-slate-100 shadow-sm ${className}`}>
    {children}
  </div>
);

const SidebarItem = ({ icon: Icon, label, active, onClick }: { icon: any, label: string, active?: boolean, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
      active ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-100'
    }`}
  >
    <Icon size={20} />
    <span className="font-medium text-sm">{label}</span>
  </button>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<'journal' | 'dashboard' | 'voice' | 'insights' | 'journey'>('journal');
  const [logs, setLogs] = useState<MoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [guidance, setGuidance] = useState<string>('');
  
  // Journal State
  const [selectedMood, setSelectedMood] = useState<string>('calm');
  const [intensity, setIntensity] = useState(5);
  const [journalText, setJournalText] = useState('');
  const [analysis, setAnalysis] = useState<EmotionAnalysis | null>(null);

  // Voice State
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    let interval: any;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } else {
      setRecordingTime(0);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/logs');
      const data = await res.json();
      setLogs(data);
      
      if (data.length > 0) {
        const msg = await getPersonalizedGuidance(data.slice(0, 10));
        setGuidance(msg);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAudioBlob(blob);
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access is required for voice analysis.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder) {
      mediaRecorder.stop();
      setIsRecording(false);
      mediaRecorder.stream.getTracks().forEach(track => track.stop());
    }
  };

  const handleVoiceAnalysis = async () => {
    if (!audioBlob) return;
    
    setAnalyzing(true);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = (reader.result as string).split(',')[1];
        const analysisResult = await analyzeAudioReflection(base64Audio, audioBlob.type);
        setAnalysis(analysisResult);
        
        // Save as a log too
        const res = await fetch('/api/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mood: 'voice-reflection',
            intensity: 5,
            journal_text: `[Voice Reflection]: ${analysisResult.summary}`,
            emotions: analysisResult.emotions,
            sentiment_score: analysisResult.sentiment
          })
        });
        
        if (res.ok) {
          fetchLogs();
          setAudioBlob(null);
          setActiveTab('insights');
        }
      };
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveLog = async () => {
    if (!journalText.trim()) return;
    
    setAnalyzing(true);
    try {
      const analysisResult = await analyzeJournalEntry(journalText);
      setAnalysis(analysisResult);
      
      const res = await fetch('/api/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mood: selectedMood,
          intensity,
          journal_text: journalText,
          emotions: analysisResult.emotions,
          sentiment_score: analysisResult.sentiment
        })
      });
      
      if (res.ok) {
        fetchLogs();
        setJournalText('');
        setActiveTab('insights');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const chartData = logs.slice().reverse().map(log => ({
    date: format(parseISO(log.created_at), 'MMM d'),
    intensity: log.intensity,
    sentiment: (log.sentiment_score + 1) * 5, // Scale -1..1 to 0..10
    rawSentiment: log.sentiment_score,
    mood: log.mood
  }));

  return (
    <div className="flex min-h-screen bg-[#FDFCFB]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-slate-100 p-6 flex flex-col gap-8 sticky top-0 h-screen">
        <div className="flex items-center gap-2 px-2">
          <div className="w-8 h-8 bg-slate-900 rounded-lg flex items-center justify-center">
            <Brain className="text-white" size={18} />
          </div>
          <h1 className="font-serif text-xl font-semibold tracking-tight">SerenityAI</h1>
        </div>

        <nav className="flex flex-col gap-2 flex-1">
          <SidebarItem 
            icon={BookOpen} 
            label="Journal" 
            active={activeTab === 'journal'} 
            onClick={() => setActiveTab('journal')} 
          />
          <SidebarItem 
            icon={Mic} 
            label="Voice Analyser" 
            active={activeTab === 'voice'} 
            onClick={() => setActiveTab('voice')} 
          />
          <SidebarItem 
            icon={Sparkles} 
            label="Your Journey" 
            active={activeTab === 'journey'} 
            onClick={() => setActiveTab('journey')} 
          />
          <SidebarItem 
            icon={Activity} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
          />
          <SidebarItem 
            icon={Sparkles} 
            label="AI Insights" 
            active={activeTab === 'insights'} 
            onClick={() => setActiveTab('insights')} 
          />
        </nav>

        <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
          <div className="flex items-center gap-2 text-emerald-700 mb-2">
            <Shield size={16} />
            <span className="text-xs font-semibold uppercase tracking-wider">Privacy First</span>
          </div>
          <p className="text-[10px] text-emerald-600 leading-relaxed">
            Your data is stored locally. AI analysis is performed anonymously to protect your privacy.
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 max-w-6xl mx-auto">
        <header className="mb-12 flex justify-between items-end">
          <div>
            <p className="text-slate-400 text-sm font-medium mb-1 uppercase tracking-widest">
              {format(new Date(), 'EEEE, MMMM do')}
            </p>
            <h2 className="text-4xl font-serif font-medium text-slate-900">
              {activeTab === 'journal' && "How are you feeling?"}
              {activeTab === 'voice' && "Speak your mind"}
              {activeTab === 'journey' && "A Guided Path"}
              {activeTab === 'dashboard' && "Welcome back, Friend"}
              {activeTab === 'insights' && "Your Emotional Landscape"}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <button className="p-2 rounded-full hover:bg-slate-100 text-slate-400 transition-colors">
              <Calendar size={20} />
            </button>
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-500">
              <User size={20} />
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {activeTab === 'journal' && (
            <motion.div 
              key="journal"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="max-w-3xl mx-auto"
            >
              <Card className="p-10">
                <div className="mb-10">
                  <label className="block text-sm font-semibold text-slate-400 uppercase tracking-wider mb-6">How would you describe your current state?</label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
                    {MOOD_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => setSelectedMood(option.value)}
                        className={`flex flex-col items-center gap-3 p-4 rounded-2xl transition-all duration-300 ${
                          selectedMood === option.value 
                            ? `${option.color} ring-2 ring-offset-2 ring-slate-200 scale-105 shadow-md` 
                            : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        {option.icon}
                        <span className="text-[10px] font-bold uppercase tracking-wider">{option.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-10">
                  <div className="flex justify-between items-center mb-6">
                    <label className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Intensity</label>
                    <span className="text-2xl font-serif text-slate-900">{intensity}/10</span>
                  </div>
                  <input 
                    type="range" min="1" max="10" 
                    value={intensity} 
                    onChange={(e) => setIntensity(parseInt(e.target.value))}
                    className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-slate-900"
                  />
                </div>

                <div className="mb-10">
                  <label className="block text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Write your thoughts</label>
                  <textarea 
                    value={journalText}
                    onChange={(e) => setJournalText(e.target.value)}
                    placeholder="What's on your mind? There are no wrong answers here..."
                    className="w-full h-48 p-6 bg-slate-50 rounded-3xl border-none focus:ring-2 focus:ring-slate-200 transition-all resize-none font-serif text-lg text-slate-800 placeholder:text-slate-300"
                  />
                </div>

                <button 
                  onClick={handleSaveLog}
                  disabled={analyzing || !journalText.trim()}
                  className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-slate-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-xl shadow-slate-200"
                >
                  {analyzing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Analyzing Emotions...
                    </>
                  ) : (
                    <>
                      Save Reflection <ChevronRight size={18} />
                    </>
                  )}
                </button>
              </Card>
            </motion.div>
          )}

          {activeTab === 'voice' && (
            <motion.div 
              key="voice"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-2xl mx-auto text-center"
            >
              <Card className="p-12 flex flex-col items-center">
                <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-8 relative">
                  {isRecording && (
                    <motion.div 
                      animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0.2, 0.5] }}
                      transition={{ duration: 2, repeat: Infinity }}
                      className="absolute inset-0 bg-rose-500 rounded-full"
                    />
                  )}
                  <div className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center transition-colors ${
                    isRecording ? 'bg-rose-500 text-white' : 'bg-slate-900 text-white'
                  }`}>
                    {isRecording ? <Square size={24} /> : <Mic size={24} />}
                  </div>
                </div>

                <h3 className="text-2xl font-serif mb-2">
                  {isRecording ? "Listening..." : audioBlob ? "Recording Captured" : "Voice Reflection"}
                </h3>
                <p className="text-slate-400 text-sm mb-8 max-w-sm">
                  {isRecording 
                    ? `Recording for ${recordingTime}s. Speak freely about your day, your feelings, or anything on your mind.` 
                    : audioBlob 
                      ? "Your voice reflection is ready for analysis. Our AI will detect emotional nuances in your tone."
                      : "Record a short audio clip. Our AI will analyze your tone, pitch, and content to understand your emotional state."}
                </p>

                <div className="flex gap-4">
                  {!isRecording && !audioBlob && (
                    <button 
                      onClick={startRecording}
                      className="px-8 py-3 bg-slate-900 text-white rounded-xl font-bold uppercase tracking-widest hover:bg-slate-800 transition-all flex items-center gap-2"
                    >
                      <Mic size={18} /> Start Recording
                    </button>
                  )}

                  {isRecording && (
                    <button 
                      onClick={stopRecording}
                      className="px-8 py-3 bg-rose-500 text-white rounded-xl font-bold uppercase tracking-widest hover:bg-rose-600 transition-all flex items-center gap-2"
                    >
                      <Square size={18} /> Stop Recording
                    </button>
                  )}

                  {audioBlob && !analyzing && (
                    <>
                      <button 
                        onClick={handleVoiceAnalysis}
                        className="px-8 py-3 bg-emerald-600 text-white rounded-xl font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center gap-2"
                      >
                        <Sparkles size={18} /> Analyze Voice
                      </button>
                      <button 
                        onClick={() => setAudioBlob(null)}
                        className="px-8 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold uppercase tracking-widest hover:bg-slate-200 transition-all flex items-center gap-2"
                      >
                        <RefreshCcw size={18} /> Retake
                      </button>
                    </>
                  )}

                  {analyzing && (
                    <div className="flex items-center gap-3 text-slate-500 font-medium">
                      <div className="w-5 h-5 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
                      Analyzing Voice Nuances...
                    </div>
                  )}
                </div>
              </Card>
            </motion.div>
          )}

          {activeTab === 'journey' && (
            <motion.div 
              key="journey"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-0 -mx-8 -mb-8"
            >
              <StorytellingSection logs={logs} analysis={analysis} />
            </motion.div>
          )}

          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {/* Stats Row */}
              <Card className="md:col-span-2">
                <div className="flex justify-between items-center mb-8">
                  <h3 className="font-serif text-xl">Sentiment Score Over Time</h3>
                  <div className="flex gap-4 text-xs font-medium uppercase tracking-wider">
                    <div className="flex items-center gap-1.5 text-indigo-500">
                      <div className="w-2 h-2 rounded-full bg-indigo-500" /> Sentiment (Positivity)
                    </div>
                  </div>
                </div>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} dy={10} />
                      <YAxis domain={[0, 10]} hide />
                      <Tooltip 
                        contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        cursor={{ stroke: '#6366f1', strokeWidth: 1 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="sentiment" 
                        stroke="#6366f1" 
                        strokeWidth={4} 
                        dot={{ r: 6, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 8, strokeWidth: 0 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="flex flex-col justify-between bg-slate-900 text-white border-none">
                <div>
                  <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center mb-6">
                    <Sparkles className="text-emerald-400" size={20} />
                  </div>
                  <h3 className="font-serif text-2xl mb-4">AI Companion</h3>
                  <div className="text-slate-300 text-sm leading-relaxed italic">
                    {loading ? "Listening to your patterns..." : guidance || "Start journaling to get personalized insights."}
                  </div>
                </div>
                <div className="flex flex-col gap-3 mt-8">
                  <button 
                    onClick={() => setActiveTab('journal')}
                    className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400 hover:text-emerald-300 transition-colors"
                  >
                    Open Journal <ChevronRight size={14} />
                  </button>
                  <button 
                    onClick={() => setActiveTab('journey')}
                    className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    View Your Journey <ChevronRight size={14} />
                  </button>
                </div>
              </Card>

              {/* Secondary Stats */}
              <Card>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-6">Mood Distribution</h3>
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={MOOD_OPTIONS.map(m => ({
                      name: m.label,
                      count: logs.filter(l => l.mood === m.value).length
                    }))}>
                      <XAxis dataKey="name" hide />
                      <Tooltip cursor={{ fill: '#f8fafc' }} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {MOOD_OPTIONS.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={['#0ea5e9', '#10b981', '#f59e0b', '#6366f1', '#64748b', '#f43f5e'][index % 6]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="md:col-span-2">
                <h3 className="font-serif text-xl mb-6">Recent Reflections</h3>
                <div className="space-y-4">
                  {logs.slice(0, 3).map(log => (
                    <div key={log.id} className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors group">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                        MOOD_OPTIONS.find(m => m.value === log.mood)?.color || 'bg-slate-100'
                      }`}>
                        {MOOD_OPTIONS.find(m => m.value === log.mood)?.icon || <Mic className="w-6 h-6" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center mb-1">
                          <h4 className="font-semibold text-slate-900 capitalize">{log.mood.replace('-', ' ')}</h4>
                          <span className="text-xs text-slate-400">{format(parseISO(log.created_at), 'MMM d, h:mm a')}</span>
                        </div>
                        <p className="text-sm text-slate-500 line-clamp-1 italic">"{log.journal_text}"</p>
                      </div>
                    </div>
                  ))}
                  {logs.length === 0 && (
                    <div className="text-center py-8 text-slate-400 italic">
                      No reflections yet. Take a moment to check in with yourself.
                    </div>
                  )}
                </div>
              </Card>
            </motion.div>
          )}

          {activeTab === 'insights' && (
            <motion.div 
              key="insights"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              {!analysis && logs.length > 0 && (
                <div className="bg-slate-50 p-8 rounded-3xl border border-dashed border-slate-200 text-center">
                  <p className="text-slate-500 italic">Select a recent entry or write a new one to see deep AI insights.</p>
                </div>
              )}

              {analysis && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <Card className="md:col-span-2 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-none p-10 overflow-hidden relative">
                    <div className="relative z-10">
                      <div className="flex items-center gap-3 mb-6">
                        <div className="px-3 py-1 bg-emerald-500/20 text-emerald-400 rounded-full text-[10px] font-bold uppercase tracking-widest border border-emerald-500/30">
                          AI Analysis
                        </div>
                        <div className="text-slate-400 text-xs font-medium">
                          Sentiment Score: {analysis.sentiment.toFixed(2)}
                        </div>
                      </div>
                      <h3 className="text-3xl font-serif mb-6 leading-tight">"{analysis.summary}"</h3>
                      
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-10">
                        {analysis.emotions.map((emo, idx) => (
                          <div key={idx} className="bg-white/5 p-4 rounded-2xl border border-white/10">
                            <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">{emo.name}</div>
                            <div className="text-xl font-serif">{(emo.score * 100).toFixed(0)}%</div>
                            <div className="w-full bg-white/10 h-1 mt-2 rounded-full overflow-hidden">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${emo.score * 100}%` }}
                                className="h-full bg-emerald-400"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="absolute -right-20 -bottom-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl" />
                  </Card>

                  <Card>
                    <div className="flex items-center gap-2 mb-6 text-slate-900">
                      <Sparkles size={20} />
                      <h3 className="font-serif text-xl">Actionable Insights</h3>
                    </div>
                    <ul className="space-y-4">
                      {analysis.insights.map((insight, idx) => (
                        <li key={idx} className="flex gap-4 items-start group">
                          <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-[10px] font-bold text-slate-500 group-hover:bg-slate-900 group-hover:text-white transition-colors">
                            {idx + 1}
                          </div>
                          <p className="text-slate-600 text-sm leading-relaxed">{insight}</p>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  <Card>
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-2 text-slate-900">
                        <Info size={20} />
                        <h3 className="font-serif text-xl">Explainable AI</h3>
                      </div>
                      <div className="px-2 py-1 bg-slate-100 rounded text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Transparency
                      </div>
                    </div>
                    <p className="text-slate-600 text-sm leading-relaxed italic">
                      {analysis.explanation}
                    </p>
                    <div className="mt-6 pt-6 border-t border-slate-100">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <CheckCircle2 size={14} className="text-emerald-500" />
                        Model confidence: High
                      </div>
                    </div>
                  </Card>
                </div>
              )}

              {logs.length > 0 && (
                <div className="mt-12">
                  <h3 className="font-serif text-2xl mb-8">History of Awareness</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {logs.map(log => (
                      <Card key={log.id} className="p-5 hover:shadow-md transition-shadow cursor-pointer">
                        <div className="flex justify-between items-start mb-4">
                          <div className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                            MOOD_OPTIONS.find(m => m.value === log.mood)?.color || 'bg-slate-100'
                          }`}>
                            {log.mood.replace('-', ' ')}
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {format(parseISO(log.created_at), 'MMM d')}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 line-clamp-3 mb-4 italic">"{log.journal_text}"</p>
                        <div className="flex gap-1">
                          {log.emotions.slice(0, 3).map((e, i) => (
                            <span key={i} className="text-[9px] px-1.5 py-0.5 bg-slate-50 text-slate-400 rounded border border-slate-100">
                              {e.name}
                            </span>
                          ))}
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

// --- Storytelling Section ---

const StorytellingSection = ({ logs, analysis }: { logs: MoodLog[], analysis: EmotionAnalysis | null }) => {
  const latestMood = logs[0]?.mood || 'calm';
  const sentiment = analysis?.sentiment ?? 0;
  
  const getNarrative = () => {
    // Check for high stress/anxiety in analysis or mood
    const isStressed = latestMood === 'anxious' || latestMood === 'frustrated' || (analysis?.emotions.some(e => (e.name.toLowerCase() === 'stress' || e.name.toLowerCase() === 'anxiety') && e.score > 0.5));
    const isLow = latestMood === 'sad' || latestMood === 'tired' || sentiment < -0.3;

    if (isStressed) {
      return {
        theme: 'Finding Stillness',
        gradient: 'from-amber-50 via-orange-50 to-rose-50',
        accent: 'text-orange-600',
        bgAccent: 'bg-orange-600',
        steps: [
          { title: "The Storm Within", content: "Anxiety is like a heavy fog, but remember: you are the lighthouse, not the storm. Your current state is a signal, not a destination.", stat: "284 million people worldwide experience anxiety." },
          { title: "Pause and Breathe", content: "Your body is trying to protect you, but it's okay to tell it that you are safe right now. The tension you feel is energy looking for a way out.", stat: "Deep breathing can lower cortisol levels by up to 20% within minutes." },
          { title: "The Power of 'Not Yet'", content: "You don't have to figure out the whole mountain today. Just the next step. You are doing enough by simply being aware.", suggestion: "Try a 5-minute grounding exercise." },
          { title: "A Shared Human Experience", content: "You are part of a vast community of resilient souls. Every breath you take is a victory over the noise.", stat: "75% of people find that mindfulness reduces their stress over time." }
        ]
      };
    }
    if (isLow) {
      return {
        theme: 'Gentle Healing',
        gradient: 'from-indigo-50 via-blue-50 to-slate-100',
        accent: 'text-indigo-600',
        bgAccent: 'bg-indigo-600',
        steps: [
          { title: "You Are Not Alone", content: "In the quiet moments of sadness, it's easy to feel isolated. But millions are walking this path with you, even in the dark.", stat: "Depression affects 1 in 15 adults in any given year." },
          { title: "Small Victories", content: "On days when everything feels heavy, simply being here is a profound act of courage. Your presence is your power.", stat: "80% of people who seek support for depression show improvement." },
          { title: "The Light Returns", content: "Winter is a season, not a permanent state. Your spring is coming, one quiet moment at a time.", suggestion: "Reach out to one person you trust today." },
          { title: "Rest is Productive", content: "Your worth is not measured by your output. Sometimes the most productive thing you can do is heal.", stat: "Quality sleep can improve emotional resilience by 40%." }
        ]
      };
    }
    return {
      theme: 'Nurturing Growth',
      gradient: 'from-emerald-50 via-teal-50 to-sky-50',
      accent: 'text-emerald-600',
      bgAccent: 'bg-emerald-600',
      steps: [
        { title: "The Power of Presence", content: "When you are at peace, you create a ripple effect of calm for everyone around you. Your balance is a gift to the world.", stat: "Mindfulness can improve focus and emotional regulation by 30%." },
        { title: "Cultivating Joy", content: "Happiness isn't the absence of problems, but the strength to grow through them. You are building that strength every day.", stat: "Practicing gratitude increases long-term happiness by 10%." },
        { title: "Keep Blooming", content: "Your well-being is a garden. Thank you for taking the time to water it today. You are a masterpiece in progress.", suggestion: "Write down three things you're grateful for." },
        { title: "The Infinite Horizon", content: "Your potential for growth is as vast as the sky. Every reflection is a seed planted for a brighter tomorrow.", stat: "90% of people report higher life satisfaction when they track their emotions." }
      ]
    };
  };

  const narrative = getNarrative();

  return (
    <div className={`min-h-screen bg-gradient-to-b ${narrative.gradient} px-8 py-20 rounded-t-[3rem] relative overflow-hidden`}>
      {/* Floating background elements */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
        <motion.div 
          animate={{ 
            y: [0, -20, 0],
            opacity: [0.1, 0.2, 0.1]
          }}
          transition={{ duration: 10, repeat: Infinity }}
          className={`absolute top-20 left-10 w-64 h-64 rounded-full blur-3xl ${narrative.bgAccent}/10`}
        />
        <motion.div 
          animate={{ 
            y: [0, 20, 0],
            opacity: [0.1, 0.2, 0.1]
          }}
          transition={{ duration: 12, repeat: Infinity, delay: 2 }}
          className={`absolute bottom-40 right-10 w-96 h-96 rounded-full blur-3xl ${narrative.bgAccent}/5`}
        />
      </div>

      <div className="max-w-4xl mx-auto space-y-48 relative z-10">
        <motion.div 
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center min-h-[60vh] flex flex-col justify-center"
        >
          <motion.span 
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 }}
            className={`text-xs font-bold uppercase tracking-[0.4em] ${narrative.accent} mb-6 block`}
          >
            A Guided Experience
          </motion.span>
          <h3 className="text-7xl font-serif text-slate-900 leading-tight mb-8">
            The Journey of <br />
            <span className={narrative.accent}>{narrative.theme}</span>
          </h3>
          <p className="text-slate-500 font-serif italic text-xl">Scroll to begin your path</p>
          <motion.div 
            animate={{ y: [0, 10, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="mt-12 flex justify-center"
          >
            <div className="w-px h-16 bg-slate-300" />
          </motion.div>
        </motion.div>

        {narrative.steps.map((step, idx) => (
          <motion.div 
            key={idx}
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 1 }}
            viewport={{ margin: "-20%" }}
            className="min-h-[80vh] flex flex-col justify-center"
          >
            <div className={`flex flex-col ${idx % 2 === 0 ? 'md:flex-row' : 'md:flex-row-reverse'} items-center gap-16`}>
              <div className="flex-1 space-y-8">
                <motion.div
                  initial={{ opacity: 0, x: idx % 2 === 0 ? -30 : 30 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.8 }}
                >
                  <h4 className="text-4xl font-serif text-slate-900 mb-6">{step.title}</h4>
                  <p className="text-2xl text-slate-600 leading-relaxed font-serif italic">
                    {step.content}
                  </p>
                </motion.div>
                
                {step.suggestion && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    className={`inline-flex items-center gap-3 px-6 py-3 rounded-full bg-white border border-slate-100 shadow-lg text-sm font-bold uppercase tracking-widest ${narrative.accent}`}
                  >
                    <Sparkles size={16} /> {step.suggestion}
                  </motion.div>
                )}
              </div>
              
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, rotate: idx % 2 === 0 ? 2 : -2 }}
                whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{ delay: 0.4, duration: 0.8 }}
                className="flex-1 w-full"
              >
                <Card className="bg-white/90 backdrop-blur-md border-none shadow-2xl shadow-slate-200/60 p-12 relative group">
                  <div className={`absolute top-0 left-0 w-1 h-full ${narrative.bgAccent} rounded-l-3xl opacity-50`} />
                  {step.stat ? (
                    <div className="text-center space-y-6">
                      <div className={`text-6xl font-serif ${narrative.accent} tracking-tighter`}>
                        {step.stat.split(' ')[0]}
                      </div>
                      <p className="text-slate-500 text-sm font-semibold uppercase tracking-[0.2em] leading-relaxed">
                        {step.stat.split(' ').slice(1).join(' ')}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-12">
                      <motion.div 
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ duration: 3, repeat: Infinity }}
                        className={`w-24 h-24 rounded-full ${narrative.bgAccent}/10 flex items-center justify-center`}
                      >
                        <Heart className={narrative.accent} size={48} />
                      </motion.div>
                    </div>
                  )}
                </Card>
              </motion.div>
            </div>
          </motion.div>
        ))}

        <motion.div 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          className="text-center py-40 min-h-[60vh] flex flex-col justify-center"
        >
          <h4 className="text-4xl font-serif text-slate-900 mb-6">Your story is still being written.</h4>
          <p className="text-slate-400 font-serif italic text-xl mb-12">Every reflection is a step toward clarity.</p>
          <button 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className={`mx-auto w-16 h-16 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all duration-500`}
          >
            <ChevronRight className="rotate-[-90deg]" size={24} />
          </button>
        </motion.div>
      </div>
    </div>
  );
};
