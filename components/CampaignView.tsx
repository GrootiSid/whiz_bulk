
import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Campaign, Contact, ExtractionStatus, SavedTemplate } from '../types';
import { parseFileContent } from '../services/gemini';
import { parseFileToText } from '../utils/fileParser';
import { processSpintax } from '../utils/spintax';
import { useLocalStorage } from '../hooks/useLocalStorage';

interface CampaignViewProps {
  campaign: Campaign;
  onUpdateCampaign: (updated: Campaign) => void;
  onBack: () => void;
}

export const CampaignView: React.FC<CampaignViewProps> = ({ 
  campaign, 
  onUpdateCampaign, 
  onBack 
}) => {
  const [status, setStatus] = useState<ExtractionStatus>('idle');
  const [activeTab, setActiveTab] = useState<'setup' | 'campaign'>('setup');
  const [sendingIndex, setSendingIndex] = useState<number>(-1);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Template Library
  const [savedTemplates, setSavedTemplates] = useLocalStorage<SavedTemplate[]>('whizbulk_templates', []);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  // Local state for immediate edits, synced to parent on change
  const [contacts, setContacts] = useState<Contact[]>(campaign.contacts);
  const [template, setTemplate] = useState(campaign.template);

  // Sync back to parent/storage when local changes settle
  useEffect(() => {
    onUpdateCampaign({
      ...campaign,
      contacts,
      template,
      updatedAt: Date.now()
    });
  }, [contacts, template]); // Warning: this might be too frequent, but okay for local app

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setStatus('parsing');
    try {
      const text = await parseFileToText(file);
      const extracted = await parseFileContent(text, file.name);
      
      // Append or Replace? Let's Append for "More Loaded" feel, but warn?
      // For now, let's just append new contacts to existing ones
      const newContacts = [...contacts, ...extracted];
      setContacts(newContacts);
      setStatus('success');
    } catch (error) {
      console.error("Extraction failed", error);
      setStatus('error');
    }
  };

  const getMessage = (contact: Contact, useSpintax = false) => {
    let msg = template.replace(/\{\{name\}\}/g, contact.name);
    Object.entries(contact.customFields).forEach(([key, value]) => {
      const regex = new RegExp(`\\{\\{${key}\\}\\x7d`, 'g');
      msg = msg.replace(regex, value);
    });
    
    if (useSpintax) {
      msg = processSpintax(msg);
    }
    return msg;
  };

  const sendNext = () => {
    const nextIndex = contacts.findIndex(c => c.status === 'pending');
    if (nextIndex === -1) {
      setSendingIndex(-1);
      alert("All messages processed!");
      return;
    }

    setSendingIndex(nextIndex);
    const contact = contacts[nextIndex];
    // Process Spintax at send time
    const finalMessage = getMessage(contact, true);
    
    const message = encodeURIComponent(finalMessage);
    const url = `https://wa.me/${contact.phone}?text=${message}`;
    
    window.open(url, '_blank');
    
    const updatedContacts = [...contacts];
    updatedContacts[nextIndex].status = 'sent';
    updatedContacts[nextIndex].lastSentAt = Date.now();
    setContacts(updatedContacts);
  };

  const exportReport = () => {
    const data = contacts.map(c => ({
      Name: c.name,
      Phone: c.phone,
      Status: c.status,
      SentTime: c.lastSentAt ? new Date(c.lastSentAt).toLocaleString() : '',
      ...c.customFields
    }));
    
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Campaign Report");
    XLSX.writeFile(wb, `${campaign.name.replace(/\s+/g, '_')}_report.xlsx`);
  };

  const saveTemplate = () => {
    if (!newTemplateName.trim()) return;
    setSavedTemplates(prev => [...prev, {
      id: crypto.randomUUID(),
      name: newTemplateName,
      content: template
    }]);
    setNewTemplateName('');
    setShowTemplateModal(false);
  };

  const loadTemplate = (tmpl: SavedTemplate) => {
    if (confirm("Replace current template?")) {
      setTemplate(tmpl.content);
      setShowTemplateModal(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <header className="flex items-center gap-4 mb-8">
        <button 
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-blue-600 transition-colors"
        >
          <i className="fa-solid fa-arrow-left"></i>
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            {campaign.name}
          </h1>
          <p className="text-slate-500 text-sm">Campaign Manager</p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Import Section */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <i className="fa-solid fa-file-import text-blue-500"></i>
              Import Contacts
            </h2>
            <div 
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                status === 'parsing' ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:border-blue-300'
              }`}
            >
              <input 
                type="file" 
                ref={fileInputRef}
                onChange={handleFileUpload} 
                accept=".csv,.txt,.json,.docx,.pdf,.xlsx,.xls,.ods"
                className="hidden" 
                id="file-upload"
              />
              <label htmlFor="file-upload" className="cursor-pointer">
                {status === 'parsing' ? (
                  <div className="space-y-3">
                    <div className="animate-spin text-3xl text-blue-500"><i className="fa-solid fa-circle-notch"></i></div>
                    <p className="text-blue-600 font-medium">Gemini is parsing...</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-4xl text-slate-300"><i className="fa-solid fa-cloud-arrow-up"></i></div>
                    <p className="text-slate-600">Click to upload files</p>
                    <p className="text-xs text-slate-400">CSV, Excel, PDF, Word, JSON</p>
                  </div>
                )}
              </label>
            </div>
          </section>

          {/* Message Composer */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4">
               <h2 className="text-lg font-semibold flex items-center gap-2">
                 <i className="fa-solid fa-pen-to-square text-orange-500"></i>
                 Message
               </h2>
               <button 
                 onClick={() => setShowTemplateModal(true)}
                 className="text-xs bg-slate-100 text-slate-600 px-3 py-1 rounded hover:bg-slate-200"
               >
                 <i className="fa-solid fa-bookmark mr-1"></i> Templates
               </button>
            </div>
            
            <div className="space-y-4">
              <div className="relative">
                <textarea 
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  className="w-full h-40 p-4 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-sm"
                  placeholder="Type message... Use {Hi|Hello} for variations."
                />
                <div className="absolute bottom-2 right-2 flex gap-1">
                   <button 
                    onClick={() => setTemplate(prev => prev + " {{name}}")}
                    className="text-[10px] bg-slate-100 px-2 py-1 rounded border border-slate-200 hover:bg-slate-200"
                   >
                     + Name
                   </button>
                   <button 
                    onClick={() => setTemplate(prev => prev + " {Hi|Hello|Hey}")}
                    className="text-[10px] bg-slate-100 px-2 py-1 rounded border border-slate-200 hover:bg-slate-200"
                   >
                     + Spintax
                   </button>
                </div>
              </div>
              
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Live Preview (Spintax Applied)</h3>
                <div className="bg-green-100 p-3 rounded-lg rounded-tl-none border border-green-200 relative max-w-[90%]">
                   <p className="text-xs text-slate-800 break-words whitespace-pre-wrap">
                     {contacts.length > 0 ? getMessage(contacts[0], true) : getMessage({ id: '0', name: 'John', phone: '', customFields: {}, status: 'pending' }, true)}
                   </p>
                </div>
              </div>

              <button 
                onClick={sendNext}
                disabled={contacts.length === 0}
                className={`w-full py-4 rounded-xl font-bold text-white flex items-center justify-center gap-2 transition-all shadow-lg ${
                  contacts.length > 0 
                    ? 'bg-green-600 hover:bg-green-700 shadow-green-200 active:scale-95' 
                    : 'bg-slate-300 cursor-not-allowed shadow-none'
                }`}
              >
                <i className="fa-solid fa-paper-plane"></i>
                Start Sending
              </button>
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-7">
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 h-full flex flex-col overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
               <div>
                <h2 className="text-lg font-semibold text-slate-800">Contacts ({contacts.length})</h2>
               </div>
               <div className="flex gap-2">
                  <button 
                    onClick={exportReport}
                    disabled={contacts.length === 0}
                    className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-600 hover:border-blue-300 transition-colors"
                  >
                    <i className="fa-solid fa-download mr-1"></i> Export Report
                  </button>
               </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar min-h-[500px]">
              {contacts.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-4">
                   <p>No contacts yet.</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3 pl-2">Name</th>
                      <th className="pb-3">Phone</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-right pr-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {contacts.map((contact, index) => (
                      <tr 
                        key={contact.id} 
                        className={`group transition-colors ${sendingIndex === index ? 'bg-blue-50' : 'hover:bg-slate-50/50'}`}
                      >
                        <td className="py-4 pl-2">
                           <div className="font-medium text-slate-700 text-sm">{contact.name}</div>
                        </td>
                        <td className="py-4 text-sm text-slate-600 font-mono">
                          {contact.phone}
                        </td>
                        <td className="py-4">
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                            contact.status === 'sent' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {contact.status}
                          </span>
                        </td>
                        <td className="py-4 text-right pr-2">
                           <button 
                            onClick={() => {
                                const message = encodeURIComponent(getMessage(contact, true));
                                window.open(`https://wa.me/${contact.phone}?text=${message}`, '_blank');
                                const up = [...contacts];
                                up[index].status = 'sent';
                                up[index].lastSentAt = Date.now();
                                setContacts(up);
                            }}
                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-green-600 hover:text-white transition-all"
                           >
                             <i className="fa-solid fa-share"></i>
                           </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl">
             <div className="flex justify-between items-center mb-4">
               <h3 className="font-bold text-lg">Template Library</h3>
               <button onClick={() => setShowTemplateModal(false)} className="text-slate-400 hover:text-slate-600">
                 <i className="fa-solid fa-times"></i>
               </button>
             </div>
             
             {/* Save Current */}
             <div className="flex gap-2 mb-6 pb-6 border-b border-slate-100">
               <input 
                 type="text" 
                 placeholder="Name for current template..."
                 value={newTemplateName}
                 onChange={(e) => setNewTemplateName(e.target.value)}
                 className="flex-1 p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-blue-500"
               />
               <button 
                 onClick={saveTemplate}
                 className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"
               >
                 Save
               </button>
             </div>

             {/* List Saved */}
             <div className="space-y-2 max-h-60 overflow-y-auto">
               {savedTemplates.length === 0 ? (
                 <p className="text-center text-slate-400 text-sm">No saved templates</p>
               ) : (
                 savedTemplates.map(t => (
                   <div key={t.id} className="p-3 border border-slate-100 rounded-lg hover:bg-slate-50 flex justify-between items-center">
                     <span className="text-sm font-medium text-slate-700">{t.name}</span>
                     <div className="flex gap-2">
                       <button 
                         onClick={() => loadTemplate(t)}
                         className="text-xs text-blue-600 hover:underline"
                       >
                         Load
                       </button>
                       <button 
                         onClick={() => setSavedTemplates(prev => prev.filter(p => p.id !== t.id))}
                         className="text-xs text-red-500 hover:underline"
                       >
                         Delete
                       </button>
                     </div>
                   </div>
                 ))
               )}
             </div>
           </div>
        </div>
      )}

    </div>
  );
};
