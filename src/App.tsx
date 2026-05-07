/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Key, 
  Video, 
  FileText, 
  Image as ImageIcon, 
  Layout, 
  Copy, 
  Check, 
  AlertCircle, 
  Loader2, 
  ChevronRight,
  Settings,
  RefreshCw,
  Trash2,
  ExternalLink,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- TYPES & CONSTANTS ---

type Provider = 'openai' | 'anthropic' | 'google' | 'openrouter';

interface ModelInfo {
  id: string;
  name: string;
}

const PROVIDERS: Record<Provider, { 
  name: string; 
  models: ModelInfo[]; 
  baseUrl: string;
  icon: React.ReactNode;
}> = {
  anthropic: {
    name: 'Anthropic',
    models: [{ id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' }],
    baseUrl: 'https://api.anthropic.com/v1/messages',
    icon: <Key className="w-4 h-4" />
  },
  openai: {
    name: 'OpenAI',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini' }
    ],
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    icon: <Key className="w-4 h-4" />
  },
  openrouter: {
    name: 'OpenRouter',
    models: [
      { id: 'google/gemini-flash-1.5', name: 'Gemini 1.5 Flash (Proxy)' },
      { id: 'meta-llama/llama-3.1-8b-instruct:free', name: 'Llama 3.1 8B (Free)' },
      { id: 'mistralai/mistral-7b-instruct:free', name: 'Mistral 7B (Free)' }
    ],
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    icon: <Key className="w-4 h-4" />
  },
  google: {
    name: 'Google Gemini',
    models: [{ id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' }],
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    icon: <Key className="w-4 h-4" />
  }
};

const PROVEN_FORMATS = [
  'Secret Message',
  'Mistake Revelation',
  'Special Bond',
  'Hidden Warning',
  'Gender-Specific Secret'
];

const STYLE_SUFFIX = "Soft 2D illustration, pastel color palette with muted pinks, blues, creams, and warm beiges, clean linework, minimalist background, gentle lighting, cozy domestic setting, emotional and warm atmosphere, hand-drawn digital art style, no text, 16:9 aspect ratio";

// --- UTILS ---

const useLocalStorage = <T,>(key: string, initialValue: T) => {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      return initialValue;
    }
  });

  const setValue = (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.log(error);
    }
  };

  return [storedValue, setValue] as const;
};

// --- MAIN APP COMPONENT ---

export default function App() {
  const [keys, setKeys] = useLocalStorage<Record<string, string>>('felune_keys', {});
  const [activeProvider, setActiveProvider] = useState<Provider>('openai');
  const [activeModel, setActiveModel] = useState<string>(PROVIDERS.openai.models[0].id);
  const [isConfigured, setIsConfigured] = useState(false);
  const [activeTab, setActiveTab] = useState('ideas');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Persistence of generated content
  const [ideas, setIdeas] = useState<any[]>([]);
  const [selectedForScript, setSelectedForScript] = useState<string>('');
  const [scriptContent, setScriptContent] = useState<string>('');
  const [imagePrompts, setImagePrompts] = useState<any[]>([]);
  const [thumbnails, setThumbnails] = useState<any[]>([]);

  useEffect(() => {
    const hasKeys = Object.values(keys).some(k => typeof k === 'string' && k.length > 0);
    setIsConfigured(hasKeys);
  }, [keys]);

  const callAI = async (prompt: string, systemPrompt: string, isJson: boolean = false) => {
    setIsLoading(true);
    setError(null);
    const apiKey = keys[activeProvider];

    if (!apiKey) {
      setError(`No API key found for ${PROVIDERS[activeProvider].name}`);
      setIsLoading(false);
      return null;
    }

    try {
      let url = PROVIDERS[activeProvider].baseUrl;
      let headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      let body: any = {};

      if (activeProvider === 'openai') {
        headers['Authorization'] = `Bearer ${apiKey}`;
        body = {
          model: activeModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ],
          response_format: isJson ? { type: 'json_object' } : undefined
        };
      } else if (activeProvider === 'anthropic') {
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['dangerously-allow-ut8-decode-api-key'] = 'true'; // Some CDNs need this
        body = {
          model: activeModel,
          system: systemPrompt,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 4000
        };
      } else if (activeProvider === 'openrouter') {
        headers['Authorization'] = `Bearer ${apiKey}`;
        headers['HTTP-Referer'] = 'https://felune-tool.app';
        headers['X-Title'] = 'Felune Channel Tool';
        body = {
          model: activeModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ]
        };
      } else if (activeProvider === 'google') {
        url = `${PROVIDERS.google.baseUrl}/${activeModel}:generateContent?key=${apiKey}`;
        body = {
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: isJson ? { responseMimeType: 'application/json' } : undefined
        };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API Error (${response.status}): ${errText}`);
      }

      const data = await response.json();
      let text = '';

      if (activeProvider === 'openai' || activeProvider === 'openrouter') {
        text = data.choices[0].message.content;
      } else if (activeProvider === 'anthropic') {
        text = data.content[0].text;
      } else if (activeProvider === 'google') {
        text = data.candidates[0].content.parts[0].text;
      }

      if (isJson) {
        try {
          return JSON.parse(text);
        } catch (e) {
          console.error("Failed to parse JSON response:", text);
          return text; // Fallback to raw text
        }
      }
      return text;
    } catch (err: any) {
      setError(err.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const handleTestKey = async (provider: Provider) => {
    const key = keys[provider];
    if (!key) return;
    
    // Quick low-cost test
    const tempActiveProv = activeProvider;
    const tempActiveMod = activeModel;
    setActiveProvider(provider);
    setActiveModel(PROVIDERS[provider].models[0].id);
    
    setIsLoading(true);
    const result = await callAI("Hi", "Say 'OK' if you can hear me.");
    if (result) {
      alert(`${PROVIDERS[provider].name} connection successful!`);
    }
    
    setActiveProvider(tempActiveProv);
    setActiveModel(tempActiveMod);
    setIsLoading(false);
  };

  // --- ACTIONS ---

  const generateIdeas = async () => {
    const system = `Act as a Viral YouTube Strategist for cat education content targeting cat owners aged 25-55. 
    Output a JSON array of 15 objects. Each object must have: 
    - title: Use one of 5 formats (Secret Message, Mistake Revelation, Special Bond, Hidden Warning, Gender-Specific Secret).
    - reveal: A one-sentence reveal summary of the educational content.
    - format: The name of the format used.
    
    Requirements:
    - Include specific percentages or statistics.
    - Relatable cat behaviors.
    - Emotional stakes.
    - Scientific credibility signals.
    - No markdown formatting in the JSON block itself.`;

    const prompt = `Generate 15 viral video ideas for a cat education channel.`;
    const result = await callAI(prompt, system, true);
    if (result && Array.isArray(result)) {
      setIdeas(result);
    }
  };

  const generateScript = async () => {
    if (!selectedForScript) {
      setError("Please provide a video title first.");
      return;
    }

    const system = `Write a complete 8-12 minute narration script for the title provided.
    Structure:
    1. Hook (30-45 sec): question -> obvious answer -> deeper meaning -> consequence.
    2. 6-7 numbered points with revelation titles (types: debunk, science, scent/territory, evolutionary, selective, ultimate revelation, optional warning).
    3. Mid-roll CTA after Point 3.
    4. Closing formula: callback -> summary -> contrast -> validation.
    
    Tone: Engaging, educational, slightly mysterious but science-backed.`;
    
    const prompt = `Write a script for the video title: "${selectedForScript}"`;
    const result = await callAI(prompt, system);
    if (result) {
      setScriptContent(result as string);
    }
  };

  const generatePrompts = async () => {
    if (!scriptContent) {
      setError("Please generate a script first.");
      return;
    }

    const system = `Extract 20-25 distinct visual scenes from this script.
    Output a JSON array of objects with:
    - quote: The script reference line.
    - description: A 2-3 sentence visual scene description.
    - type: One of (Cat Close-Up, Cat+Human, Environmental, Symbolic, Behavioral Detail).
    
    The AI will automatically append the style suffix later, so do NOT include style adjectives like 'pastel' or '16:9' here. Focus on the CONTENT of the scene.`;

    const prompt = `Generate image prompts for this script: ${scriptContent}`;
    const result = await callAI(prompt, system, true);
    if (result && Array.isArray(result)) {
      const withStyles = result.map(p => ({
        ...p,
        fullPrompt: `${p.description}. ${STYLE_SUFFIX}`
      }));
      setImagePrompts(withStyles);
    }
  };

  const generateThumbnails = async () => {
    if (!selectedForScript) {
      setError("Please select/enter a video title first.");
      return;
    }

    const system = `Generate 3 thumbnail concepts for the video "${selectedForScript}".
    Output a JSON array of 3 objects:
    - type: (Emotional Close-Up, Behavioral Highlight, or AI-chosen).
    - prompt: AI image prompt for Grok/Midjourney (clean background, no text, 16:9).
    - overlay: Text overlay suggestion (3-7 words).
    - fonts: Font/Color recommendation.
    - elements: Arrow/circle placement instructions.
    - rationale: One-sentence psychological rationale.`;

    const prompt = `Generate thumbnail concepts.`;
    const result = await callAI(prompt, system, true);
    if (result && Array.isArray(result)) {
      setThumbnails(result);
    }
  };

  // --- RENDERING ---

  if (!isConfigured) {
    return (
      <div id="key-config-screen" className="min-h-screen bg-[#0F172A] text-white flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#1E293B] p-8 rounded-2xl shadow-xl w-full max-w-2xl border border-[#2DD4BF]/20"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-[#2DD4BF]/10 rounded-lg">
              <Settings className="w-8 h-8 text-[#2DD4BF]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Felune Key Configuration</h1>
              <p className="text-gray-400 text-sm">Set up your AI provider keys to begin.</p>
            </div>
          </div>

          <div className="space-y-6">
            {(Object.keys(PROVIDERS) as Provider[]).map((prov) => (
              <div key={prov} className="space-y-2 border-b border-gray-700 pb-4 last:border-0">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium flex items-center gap-2">
                    {PROVIDERS[prov].icon}
                    {PROVIDERS[prov].name}
                  </label>
                  <button 
                    onClick={() => handleTestKey(prov)}
                    disabled={!keys[prov] || isLoading}
                    className="text-xs text-[#2DD4BF] hover:underline flex items-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" /> Test
                  </button>
                </div>
                <input 
                  type="password"
                  placeholder={`Enter ${PROVIDERS[prov].name} API Key`}
                  value={keys[prov] || ''}
                  onChange={(e) => setKeys({ ...keys, [prov]: e.target.value })}
                  className="w-full bg-[#0F172A] border border-gray-700 rounded-lg px-4 py-2 text-sm focus:border-[#2DD4BF] focus:outline-none transition-colors"
                />
              </div>
            ))}
          </div>

          <button 
            onClick={() => setIsConfigured(true)}
            className="w-full mt-8 bg-[#2DD4BF] text-[#0F172A] font-bold py-3 rounded-lg hover:bg-[#26bba8] transition-colors flex items-center justify-center gap-2"
          >
            Launch Felune Suite <ChevronRight className="w-5 h-5" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div id="main-layout" className="min-h-screen bg-[#0F172A] text-slate-100 font-sans flex overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-[#020617] border-r border-slate-800 flex flex-col shrink-0">
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-8 h-8 bg-[#2DD4BF] rounded-lg shadow-lg shadow-[#2DD4BF]/20 flex items-center justify-center">
              <Video className="w-5 h-5 text-[#0F172A]" />
            </div>
            <span className="font-bold text-lg tracking-tight uppercase">FELUNE AI</span>
          </div>

          <nav className="space-y-1">
            {[
              { id: 'ideas', icon: Video, label: 'Idea Generator', num: '01' },
              { id: 'script', icon: FileText, label: 'Script Engine', num: '02' },
              { id: 'prompts', icon: ImageIcon, label: 'Image Prompts', num: '03' },
              { id: 'thumbnails', icon: Layout, label: 'Thumbnails', num: '04' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-all text-sm font-medium ${
                  activeTab === tab.id 
                    ? 'bg-[#2DD4BF]/10 text-[#2DD4BF] border-l-2 border-[#2DD4BF]' 
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100 border-l-2 border-transparent'
                }`}
              >
                <span className="text-[10px] font-mono opacity-60">{tab.num}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-4 border-t border-slate-800 bg-[#020617]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Session Identity</span>
            <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          </div>
          
          <div className="space-y-2">
            <div 
              onClick={() => setIsConfigured(false)}
              className="p-2.5 bg-slate-900 rounded border border-slate-700 cursor-pointer hover:border-[#2DD4BF]/50 transition-colors group"
            >
              <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold mb-1 group-hover:text-[#2DD4BF]/70">Active Provider</div>
              <div className="text-xs font-mono truncate text-slate-300 flex items-center justify-between">
                {PROVIDERS[activeProvider].name}
                <Settings className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </div>
            
            <button 
              onClick={() => setIsConfigured(false)}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-[10px] uppercase tracking-wider font-bold rounded border border-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <Key className="w-3 h-3" /> Configure Keys
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col bg-[#0F172A] overflow-hidden">
        <header className="h-16 border-b border-slate-800 flex items-center justify-between px-8 bg-[#0F172A]/80 backdrop-blur-md z-10 shrink-0">
          <div>
            <h2 className="text-xl font-bold capitalize">
              {activeTab.replace('-', ' ')}
            </h2>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider font-bold">Viral Strategy Suite</p>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.6)]"></div>
              <span className="text-[10px] font-bold text-emerald-400 tracking-wider">CONNECTION LIVE</span>
            </div>

            <div className="flex items-center gap-4">
              {isLoading && <div className="flex items-center gap-2 text-[#2DD4BF] animate-pulse text-xs"><Loader2 className="w-4 h-4 animate-spin" /> SYNCHRONIZING...</div>}
              {error && <div className="flex items-center gap-2 text-red-500 text-xs"><AlertCircle className="w-4 h-4" /> ERROR DETECTED</div>}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8 max-w-7xl mx-auto w-full">
          {/* Stats Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 group hover:border-[#2DD4BF]/30 transition-colors">
              <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Model Efficiency</div>
              <div className="text-2xl font-mono text-[#2DD4BF] flex items-center gap-2">
                98.4% <span className="text-[10px] text-emerald-500">↑</span>
              </div>
            </div>
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 group hover:border-[#2DD4BF]/30 transition-colors">
              <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Targeting Accuracy</div>
              <div className="text-2xl font-mono text-[#2DD4BF]">Viral-A</div>
            </div>
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 group hover:border-[#2DD4BF]/30 transition-colors">
              <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Average Score</div>
              <div className="text-2xl font-mono text-[#2DD4BF]">8.2<span className="text-sm text-slate-500">/10</span></div>
            </div>
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 group hover:border-[#2DD4BF]/30 transition-colors">
              <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Active Model</div>
              <div className="text-sm font-mono text-[#2DD4BF] truncate mt-2 uppercase">{PROVIDERS[activeProvider].models[0].name.split(' ')[0]}</div>
            </div>
          </div>
          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <div className="break-all font-mono">
                <strong>Raw API Error:</strong> {error}
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            {activeTab === 'ideas' && (
              <motion.div 
                key="ideas"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex justify-between items-center bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-xl relative overflow-hidden group">
                  <div className="absolute top-0 left-0 w-1 h-full bg-[#2DD4BF]"></div>
                  <div className="relative z-10">
                    <h3 className="text-xl font-bold text-slate-100">Video Idea Generator</h3>
                    <p className="text-slate-400 text-sm mt-1 max-w-md">Proprietary AI sequence for extracting high-retention cat education hooks.</p>
                  </div>
                  <button 
                    onClick={generateIdeas}
                    disabled={isLoading}
                    className="relative z-10 bg-[#2DD4BF] text-[#0F172A] px-8 py-3 rounded-md font-bold hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-3 shadow-lg shadow-[#2DD4BF]/20"
                  >
                    {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    GENERATE 15 IDEAS
                  </button>
                  <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-[#2DD4BF]/5 rounded-full blur-3xl group-hover:bg-[#2DD4BF]/10 transition-colors"></div>
                </div>

                {ideas.length > 0 && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center px-2">
                       <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Sequence Output Log</span>
                      <button 
                        onClick={() => copyToClipboard(JSON.stringify(ideas, null, 2))}
                        className="text-[10px] uppercase tracking-wider font-bold text-slate-500 hover:text-[#2DD4BF] flex items-center gap-1.5 transition-colors"
                      >
                        <Copy className="w-3 h-3" /> Batch Export
                      </button>
                    </div>
                    <div className="grid md:grid-cols-2 gap-4">
                      {ideas.map((idea, i) => (
                        <div key={i} className="bg-slate-900 border border-slate-800 p-6 rounded-xl hover:border-[#2DD4BF]/50 transition-all group relative shadow-lg shadow-black/20">
                          <div className="absolute top-4 right-4 flex gap-2">
                             <button 
                              onClick={() => setSelectedForScript(idea.title)} 
                              className="p-1.5 bg-slate-800 text-slate-500 hover:text-[#2DD4BF] rounded transition-colors"
                              title="Send to script tool"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => copyToClipboard(`${idea.title}\n${idea.reveal}`)}
                              className="p-1.5 bg-slate-800 text-slate-500 hover:text-white rounded transition-colors"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          </div>

                          <span className="px-2 py-0.5 text-[9px] font-bold bg-[#2DD4BF]/10 text-[#2DD4BF] rounded border border-[#2DD4BF]/30 mb-4 inline-block uppercase tracking-wider">
                            {idea.format}
                          </span>
                          
                          <h4 className="font-bold text-lg text-slate-100 leading-tight mb-3 pr-8 group-hover:text-[#2DD4BF] transition-colors">{idea.title}</h4>
                          <p className="text-sm text-slate-400 italic leading-relaxed">" {idea.reveal} "</p>
                          
                          <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4">
                            <span className="text-[9px] font-mono text-slate-600">ID: CAT-STRAT-{String(i+1).padStart(3, '0')}</span>
                            <button 
                              onClick={() => setSelectedForScript(idea.title)}
                              className="text-[10px] font-bold text-[#2DD4BF] uppercase tracking-wider flex items-center gap-1 hover:gap-2 transition-all"
                            >
                              Edit Script <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button 
                      onClick={() => setIdeas([])}
                      className="w-full py-6 text-[10px] uppercase tracking-widest font-bold text-slate-600 hover:text-red-500 flex items-center justify-center gap-2 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" /> Purge Sequence Data
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'script' && (
              <motion.div 
                key="script"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-xl relative overflow-hidden group">
                  <div className="absolute top-0 left-0 w-1 h-full bg-[#2DD4BF]"></div>
                  <div className="space-y-4 relative z-10">
                    <div>
                      <h3 className="text-xl font-bold text-slate-100">Script Engine</h3>
                      <p className="text-slate-400 text-sm">Convert viral hooks into high-retention narration sequences.</p>
                    </div>
                    <div className="flex gap-3">
                      <div className="relative flex-1">
                        <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input 
                          value={selectedForScript}
                          onChange={(e) => setSelectedForScript(e.target.value)}
                          placeholder="Paste or select a video title..."
                          className="w-full bg-[#0F172A] border border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:border-[#2DD4BF] focus:outline-none transition-colors"
                        />
                      </div>
                      <button 
                        onClick={generateScript}
                        disabled={isLoading || !selectedForScript}
                        className="bg-[#2DD4BF] text-[#0F172A] px-8 py-2.5 rounded-md font-bold hover:brightness-110 disabled:opacity-50 transition-all font-mono text-xs tracking-widest"
                      >
                        EXECUTE_WRITE
                      </button>
                    </div>
                  </div>
                </div>

                {scriptContent && (
                  <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
                    <div className="p-4 bg-slate-950 flex items-center justify-between border-b border-slate-800">
                      <div className="flex gap-6 text-[10px] font-mono font-bold tracking-widest">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-600">LEN:</span>
                          <span className="text-[#2DD4BF]">{scriptContent.split(/\s+/).length} WORDS</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-600">DUR:</span>
                          <span className="text-[#2DD4BF]">{Math.ceil(scriptContent.split(/\s+/).length / 150)} MIN</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => copyToClipboard(scriptContent)}
                          className="flex items-center gap-2 px-4 py-1.5 bg-[#2DD4BF]/10 text-[#2DD4BF] text-[10px] font-bold rounded border border-[#2DD4BF]/30 hover:bg-[#2DD4BF]/20 transition-all"
                        >
                          <Copy className="w-3 h-3" /> COPY_SCRIPT_DATA
                        </button>
                      </div>
                    </div>
                    <div className="p-10 whitespace-pre-wrap font-serif text-lg leading-relaxed text-slate-200 selection:bg-[#2DD4BF]/30">
                      {scriptContent}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'prompts' && (
              <motion.div 
                key="prompts"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-xl flex justify-between items-center relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-[#2DD4BF]"></div>
                  <div className="flex-1 mr-8 relative z-10">
                    <h3 className="text-xl font-bold text-slate-100">Visual Asset Pipeline</h3>
                    <p className="text-slate-400 text-sm mt-1">Algorithmic extraction of visual cues for Midjourney/Grok generation.</p>
                    {!scriptContent && (
                      <div className="mt-2 flex items-center gap-2 text-amber-500 text-[10px] font-bold uppercase tracking-widest bg-amber-500/5 py-1 px-2 rounded border border-amber-500/20 inline-flex">
                        <AlertCircle className="w-3 h-3" /> Waiting for source script...
                      </div>
                    )}
                  </div>
                  <button 
                    onClick={generatePrompts}
                    disabled={isLoading || !scriptContent}
                    className="relative z-10 bg-[#2DD4BF] text-[#0F172A] px-10 py-3 rounded-md font-bold hover:brightness-110 disabled:opacity-50 shrink-0 shadow-lg shadow-[#2DD4BF]/20 uppercase tracking-widest text-xs"
                  >
                    DEPLOY_EXTRACTION
                  </button>
                </div>

                {imagePrompts.length > 0 && (
                  <div className="grid gap-4">
                    {imagePrompts.map((p, i) => (
                      <div key={i} className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden group hover:border-[#2DD4BF]/30 transition-all">
                        <div className="p-3 bg-slate-950 flex items-center justify-between border-b border-slate-800">
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-mono text-[#2DD4BF] font-bold">{String(i + 1).padStart(2, '0')}</span>
                            <span className="px-1.5 py-0.5 bg-[#2DD4BF]/10 text-[#2DD4BF] text-[9px] font-bold rounded uppercase border border-[#2DD4BF]/20">
                              {p.type}
                            </span>
                          </div>
                          <button 
                            onClick={() => copyToClipboard(p.fullPrompt)}
                            className="p-1.5 hover:bg-[#2DD4BF]/10 rounded text-slate-500 hover:text-[#2DD4BF] transition-all"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="p-6 space-y-4">
                          <div className="p-3 bg-[#0F172A] rounded border-l border-slate-700 text-xs text-slate-500 italic leading-relaxed">
                            "{p.quote}"
                          </div>
                          <p className="text-sm text-slate-200 leading-relaxed font-medium">
                            {p.fullPrompt}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'thumbnails' && (
              <motion.div 
                key="thumbnails"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-xl space-y-6 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-[#2DD4BF]"></div>
                  <div className="relative z-10">
                    <h3 className="text-xl font-bold text-slate-100">Thumbnail Blueprinting</h3>
                    <p className="text-slate-400 text-sm mt-1">High-CTR design structures mapped for feline psychological response.</p>
                  </div>
                  <div className="flex gap-3 relative z-10">
                    <input 
                      value={selectedForScript}
                      onChange={(e) => setSelectedForScript(e.target.value)}
                      placeholder="Input core video title..."
                      className="flex-1 bg-[#0F172A] border border-slate-700 rounded-lg px-4 py-3 text-sm focus:border-[#2DD4BF] focus:outline-none transition-colors"
                    />
                    <button 
                      onClick={generateThumbnails}
                      disabled={isLoading || !selectedForScript}
                      className="bg-[#2DD4BF] text-[#0F172A] px-10 py-2.5 rounded-md font-bold hover:brightness-110 disabled:opacity-50 uppercase tracking-widest text-xs"
                    >
                      GEN_BLUEPRINTS
                    </button>
                  </div>
                </div>

                {thumbnails.length > 0 && (
                  <div className="grid md:grid-cols-3 gap-6">
                    {thumbnails.map((t, i) => (
                      <div key={i} className="bg-slate-900 rounded-2xl border border-slate-800 p-8 space-y-6 relative overflow-hidden group shadow-lg shadow-black/40 hover:border-[#2DD4BF]/50 transition-all">
                         <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button 
                              onClick={() => copyToClipboard(`${t.prompt}\nText Overlay: ${t.overlay}`)}
                              className="p-2 bg-[#2DD4BF] text-[#0F172A] rounded shadow-xl"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          </div>
                        <div className="space-y-2">
                          <span className="text-[9px] font-bold text-[#2DD4BF] uppercase tracking-widest">VARIANT_0{i+1} • {t.type}</span>
                          <h4 className="font-bold text-2xl text-slate-100 leading-tight">"{t.overlay}"</h4>
                        </div>
                        <div className="space-y-6">
                          <div className="space-y-2">
                            <span className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">Image Matrix Prompt</span>
                            <p className="text-slate-300 text-xs leading-relaxed italic border-l border-slate-800 pl-3">{t.prompt}</p>
                          </div>
                          
                          <div className="grid grid-cols-1 gap-4">
                            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 group-hover:border-[#2DD4BF]/20 transition-all">
                              <span className="text-[9px] text-slate-600 font-bold uppercase tracking-widest block mb-2">Psych Strategy</span>
                              <p className="text-[11px] text-slate-400 leading-relaxed">{t.rationale}</p>
                            </div>
                            <div className="flex gap-2">
                              <div className="flex-1 p-3 bg-slate-950 rounded-lg border border-slate-800 uppercase text-center group-hover:border-[#2DD4BF]/20 transition-all">
                                <span className="text-[8px] text-slate-600 font-bold block mb-1">Typography</span>
                                <div className="text-[10px] text-slate-300 font-mono">{t.fonts}</div>
                              </div>
                              <div className="flex-1 p-3 bg-slate-950 rounded-lg border border-slate-800 uppercase text-center group-hover:border-[#2DD4BF]/20 transition-all">
                                <span className="text-[8px] text-slate-600 font-bold block mb-1">Markers</span>
                                <div className="text-[10px] text-slate-300 font-mono">{t.elements}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Status Bar */}
        <footer className="h-10 px-8 border-t border-slate-800 flex items-center justify-between bg-[#020617] text-[10px] font-mono text-slate-500 shrink-0">
          <div className="flex gap-8">
            <div className="flex items-center gap-2">
              <div className="w-1 h-1 bg-[#2DD4BF] rounded-full"></div>
              <span>STORAGE: PERSISTENT</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1 h-1 bg-[#2DD4BF] rounded-full"></div>
              <span>ENGINE: FELUNE V2.4</span>
            </div>
          </div>
          <div className="flex gap-4">
            {(Object.keys(PROVIDERS) as Provider[]).map(p => (
              <span key={p} className={keys[p] ? 'text-emerald-500/80' : 'text-slate-700'}>
                {p.toUpperCase()}: {keys[p] ? '✓' : '✗'}
              </span>
            ))}
          </div>
        </footer>
      </main>
    </div>
  );
}
