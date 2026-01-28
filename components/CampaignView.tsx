
import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Campaign, Contact, ExtractionStatus, SavedTemplate, ActionType, ActionLog } from '../types';
import { parseFileContent } from '../services/gemini';
import { parseFileToText } from '../utils/fileParser';
import { processSpintax } from '../utils/spintax';
import { normalizePhone, isValidPhone } from '../utils/phoneUtils';
import { useLocalStorage } from '../hooks/useLocalStorage';

interface CampaignViewProps {
  campaign: Campaign;
  onUpdateCampaign: (updated: Campaign) => void;
  onBack: () => void;
}

const TOP_ECONOMIES = [
  { name: 'India', code: '91', flag: '🇮🇳' },
  { name: 'United States', code: '1', flag: '🇺🇸' },
  { name: 'China', code: '86', flag: '🇨🇳' },
  { name: 'Germany', code: '49', flag: '🇩🇪' },
  { name: 'Japan', code: '81', flag: '🇯🇵' },
  { name: 'United Kingdom', code: '44', flag: '🇬🇧' },
  { name: 'France', code: '33', flag: '🇫🇷' },
  { name: 'Italy', code: '39', flag: '🇮🇹' },
  { name: 'Brazil', code: '55', flag: '🇧🇷' },
  { name: 'Canada', code: '1', flag: '🇨🇦' },
  { name: 'Custom', code: 'custom', flag: '🌐' }
];

export const CampaignView: React.FC<CampaignViewProps> = ({
  campaign,
  onUpdateCampaign,
  onBack
}) => {
  const [status, setStatus] = useState<ExtractionStatus>('idle');
  const [activeTab, setActiveTab] = useState<'setup' | 'campaign'>('setup');
  const [sendingIndex, setSendingIndex] = useState<number>(-1);
  const [isAutoSending, setIsAutoSending] = useState(false);

  // Country Code & Import State
  const [showCountryCodeModal, setShowCountryCodeModal] = useState(false);
  const [countryCodeInput, setCountryCodeInput] = useState('91');
  const [selectedCountry, setSelectedCountry] = useState('91');
  const [pendingImports, setPendingImports] = useState<Contact[]>([]);
  const [isFixingExisting, setIsFixingExisting] = useState(false);

  // Manual Entry State
  const [importMode, setImportMode] = useState<'upload' | 'manual'>('upload');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualArea, setManualArea] = useState('');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'sent' | 'failed'>('all');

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

      // Instead of setting contacts immediately, store them as pending and ask for Country Code
      setPendingImports(extracted);
      setStatus('success');
      setIsFixingExisting(false);
      setShowCountryCodeModal(true);

      // Reset file input so same file can be selected again if needed
      if (fileInputRef.current) fileInputRef.current.value = '';

    } catch (error) {
      console.error("Extraction failed", error);
      setStatus('error');
    }
  };

  const applyCountryCode = () => {
    const source = isFixingExisting ? contacts : pendingImports;
    const processed = source.map(c => ({
      ...c,
      phone: normalizePhone(c.phone, countryCodeInput)
    }));

    if (isFixingExisting) {
      setContacts(processed);
    } else {
      setContacts(prev => [...prev, ...processed]);
    }

    setPendingImports([]);
    setIsFixingExisting(false);
    setShowCountryCodeModal(false);
  };

  const skipCountryCode = () => {
    if (!isFixingExisting) {
      setContacts(prev => [...prev, ...pendingImports]);
    }
    setPendingImports([]);
    setIsFixingExisting(false);
    setShowCountryCodeModal(false);
  };

  const filterInvalidContacts = () => {
    const before = contacts.length;
    const valid = contacts.filter(c => isValidPhone(c.phone));
    const removed = before - valid.length;
    if (removed > 0) {
      if (confirm(`Removed ${removed} invalid numbers. Keep ${valid.length} contacts?`)) {
        setContacts(valid);
      }
    } else {
      alert("No invalid numbers found!");
    }
  };

  const removeDuplicates = () => {
    const before = contacts.length;
    const unique = contacts.filter((c, index, self) =>
      index === self.findIndex((t) => t.phone === c.phone)
    );
    const removed = before - unique.length;

    if (removed > 0) {
      if (confirm(`Removed ${removed} duplicate numbers. Keep ${unique.length} contacts?`)) {
        setContacts(unique);
      }
    } else {
      alert("No duplicates found!");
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

  const logAction = (contactIndex: number, type: ActionType, notes?: string) => {
    const updatedContacts = [...contacts];
    const contact = updatedContacts[contactIndex];

    const newLog: ActionLog = {
      id: crypto.randomUUID(),
      type,
      timestamp: Date.now(),
      notes
    };

    contact.logs = [...(contact.logs || []), newLog];

    if (type === 'whatsapp') {
      contact.status = 'sent';
      contact.lastSentAt = Date.now();
    }

    setContacts(updatedContacts);
  };

  const handleAction = (index: number, type: ActionType) => {
    const contact = contacts[index];
    let url = '';

    switch (type) {
      case 'whatsapp':
        const message = encodeURIComponent(getMessage(contact, true));
        url = `https://wa.me/${contact.phone}?text=${message}`;
        break;
      case 'sms':
        const smsBody = encodeURIComponent(getMessage(contact, true));
        url = `sms:${contact.phone}?body=${smsBody}`;
        break;
      case 'call':
        url = `tel:${contact.phone}`;
        break;
    }

    window.open(url, '_blank');
    logAction(index, type);
  };

  const sendNext = () => {
    const nextIndex = contacts.findIndex(c => c.status === 'pending');
    if (nextIndex === -1) {
      setSendingIndex(-1);
      setIsAutoSending(false);
      alert("All messages processed!");
      return;
    }

    setSendingIndex(nextIndex);
    handleAction(nextIndex, 'whatsapp');
  };

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (isAutoSending) {
      timeout = setTimeout(() => {
        sendNext();
      }, 3000); // 3 seconds delay between messages
    }
    return () => clearTimeout(timeout);
  }, [isAutoSending, contacts]); // Re-run when contacts update (status changes)

  const handleBulkSend = () => {
    if (contacts.every(c => c.status === 'sent')) {
      if (!confirm("All contacts are marked as sent. Start over?")) return;
      // Optional: Reset status? For now, just let it find none and stop.
      // Actually, let's reset status for bulk send if user confirms? 
      // No, simpler: just try to send. If none pending, it stops.
      // If user wants to re-send, they might need to reset manually or we add a "Reset Status" button later.
      // For now, let's assume "Send to All" means "Send to Pending".
    }

    if (savedTemplates.length > 0 && !template) {
      setTemplate(savedTemplates[0].content);
    } else if (savedTemplates.length > 0) {
      // If template is already set, keep it? Or force first? 
      // User requirement: "send the first template message". 
      // I'll set it to the first template if available.
      setTemplate(savedTemplates[0].content);
    }

    setIsAutoSending(true);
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

  const getFilteredContacts = () => {
    return contacts.filter(c => {
      const matchesSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone.includes(searchTerm);
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  };

  const filteredContacts = getFilteredContacts();



  const handleAddManualContact = () => {
    if (!manualName.trim() || !manualPhone.trim()) {
      alert("Please enter both name and phone.");
      return;
    }

    // Normalize using current country code setting if available
    // OR just use the phone as is if user typed it fully.
    // Let's use normalize with current dropdown selection for convenience
    let normalized = normalizePhone(manualPhone, countryCodeInput);

    if (!isValidPhone(normalized)) {
      alert("Invalid phone number format.");
      return;
    }

    // Check duplicates
    if (contacts.some(c => c.phone === normalized)) {
      alert("This phone number is already in the list.");
      return;
    }

    const newContact: Contact = {
      id: crypto.randomUUID(),
      name: manualName,
      phone: normalized,
      customFields: {
        city: manualCity,
        area: manualArea
      },
      status: 'pending'
    };

    setContacts(prev => [...prev, newContact]);
    setManualName('');
    setManualPhone('');
    setManualCity('');
    setManualArea('');
    alert("Contact added!");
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
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-2">
              <h2 className="text-lg font-semibold flex-1 flex items-center gap-2">
                <i className="fa-solid fa-users text-blue-500"></i>
                Add Contacts
              </h2>
              <div className="flex bg-slate-100 p-1 rounded-lg">
                <button
                  onClick={() => setImportMode('upload')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${importMode === 'upload' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                  Upload
                </button>
                <button
                  onClick={() => setImportMode('manual')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${importMode === 'manual' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                  Manual
                </button>
              </div>
            </div>

            {importMode === 'upload' ? (
              <div
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${status === 'parsing' ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:border-blue-300'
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
            ) : (
              <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Name"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 transition-colors"
                  />

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="City (Optional)"
                      value={manualCity}
                      onChange={(e) => setManualCity(e.target.value)}
                      className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 transition-colors text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Area (Optional)"
                      value={manualArea}
                      onChange={(e) => setManualArea(e.target.value)}
                      className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 transition-colors text-sm"
                    />
                  </div>

                  <div className="flex gap-2">
                    {/* Optional: Show prefix hint? */}
                    <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-mono text-sm flex items-center">
                      +{countryCodeInput || '??'}
                    </div>
                    <input
                      type="text"
                      placeholder="Phone Number"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddManualContact()}
                      className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                  </div>
                </div>
                <button
                  onClick={handleAddManualContact}
                  disabled={!manualName || !manualPhone}
                  className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add Contact
                </button>
                <p className="text-xs text-center text-slate-400">
                  Will standardize to selected country code (+{countryCodeInput}) if 10 digits
                </p>
              </div>
            )}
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

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleBulkSend}
                  disabled={isAutoSending || contacts.length === 0}
                  className={`py-4 rounded-xl font-bold text-white flex items-center justify-center gap-2 transition-all shadow-lg ${isAutoSending
                    ? 'bg-slate-300 cursor-not-allowed'
                    : 'bg-green-600 hover:bg-green-700 shadow-green-200 active:scale-95'
                    }`}
                >
                  <i className="fa-solid fa-play"></i>
                  {isAutoSending ? 'Sending...' : 'Bulk Send'}
                </button>

                {isAutoSending && (
                  <button
                    onClick={() => setIsAutoSending(false)}
                    className="py-4 rounded-xl font-bold text-white bg-red-500 hover:bg-red-600 flex items-center justify-center gap-2 shadow-lg shadow-red-200 active:scale-95 transition-all"
                  >
                    <i className="fa-solid fa-stop"></i>
                    Stop
                  </button>
                )}
              </div>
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

              <div className="flex flex-col gap-4 p-4 border-b border-slate-100 bg-white">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
                    <input
                      type="text"
                      placeholder="Search contacts..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600 focus:outline-none focus:border-blue-500"
                  >
                    <option value="all">All Status</option>
                    <option value="pending">Pending</option>
                    <option value="sent">Sent</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setIsFixingExisting(true);
                        setShowCountryCodeModal(true);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-colors flex items-center gap-2"
                    >
                      <i className="fa-solid fa-earth-americas"></i>
                      Apply Country Code
                    </button>
                    <button
                      onClick={filterInvalidContacts}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors flex items-center gap-2"
                    >
                      <i className="fa-solid fa-filter"></i>
                      Filter Invalid
                    </button>
                    <button
                      onClick={removeDuplicates}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 transition-colors flex items-center gap-2"
                    >
                      <i className="fa-solid fa-copy"></i>
                      Dedup
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 p-4 pt-0 justify-end">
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
              ) : filteredContacts.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2">
                  <div className="text-2xl"><i className="fa-solid fa-filter-circle-xmark"></i></div>
                  <p>No contacts match your filters.</p>
                  <button onClick={() => { setSearchTerm(''); setStatusFilter('all'); }} className="text-blue-500 hover:underline text-sm">Clear Filters</button>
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
                    {filteredContacts.map((contact, index) => (
                      <tr
                        key={contact.id}
                        className={`group transition-colors ${sendingIndex === index ? 'bg-blue-50' : 'hover:bg-slate-50/50'}`}
                      >
                        <td className="py-4 pl-2">
                          <div className="font-medium text-slate-700 text-sm">{contact.name}</div>
                          {(contact.customFields?.city || contact.customFields?.area) && (
                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                              <i className="fa-solid fa-location-dot text-slate-400 text-[10px]"></i>
                              <span>
                                {[contact.customFields.area, contact.customFields.city].filter(Boolean).join(', ')}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-4 text-sm text-slate-600 font-mono">
                          {contact.phone}
                        </td>
                        <td className="py-4">
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${contact.status === 'sent' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                            {contact.status}
                          </span>
                        </td>
                        <td className="py-4 text-right pr-2">
                          <div className="flex gap-1 justify-end">
                            <button
                              onClick={() => handleAction(index, 'whatsapp')}
                              title="WhatsApp"
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-green-500 hover:border-green-500 hover:text-white transition-all"
                            >
                              <i className="fa-brands fa-whatsapp"></i>
                            </button>
                            <button
                              onClick={() => handleAction(index, 'sms')}
                              title="SMS"
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-blue-500 hover:border-blue-500 hover:text-white transition-all"
                            >
                              <i className="fa-solid fa-comment-sms"></i>
                            </button>
                            <button
                              onClick={() => handleAction(index, 'call')}
                              title="Call"
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-slate-600 hover:border-slate-600 hover:text-white transition-all"
                            >
                              <i className="fa-solid fa-phone"></i>
                            </button>
                          </div>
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

      {/* Country Code Modal */}
      {showCountryCodeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3">
                <i className="fa-solid fa-earth-americas text-xl"></i>
              </div>
              <h3 className="font-bold text-lg text-slate-800">Add Country Code?</h3>
              <p className="text-sm text-slate-500 mt-1">
                We found {pendingImports.length} contacts. Enter a country code to prefix to local numbers (10 digits).
              </p>
            </div>

            <div className="flex flex-col gap-3 mb-6">
              <div className="relative">
                <select
                  value={selectedCountry}
                  onChange={(e) => {
                    setSelectedCountry(e.target.value);
                    if (e.target.value !== 'custom') {
                      setCountryCodeInput(e.target.value);
                    } else {
                      setCountryCodeInput('');
                    }
                  }}
                  className="w-full p-3 border border-slate-200 rounded-xl outline-none focus:border-blue-500 bg-white appearance-none"
                >
                  {TOP_ECONOMIES.map(c => (
                    <option key={c.name} value={c.code}>
                      {c.flag} {c.name} {c.code !== 'custom' ? `(+${c.code})` : ''}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-3.5 pointer-events-none text-slate-500">
                  <i className="fa-solid fa-chevron-down text-xs"></i>
                </div>
              </div>

              {(selectedCountry === 'custom' || selectedCountry === '') && (
                <div className="flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
                  <span className="text-slate-400 font-bold ml-2">+</span>
                  <input
                    type="text"
                    value={countryCodeInput}
                    onChange={(e) => setCountryCodeInput(e.target.value.replace(/[^0-9]/g, ''))}
                    className="flex-1 p-3 border border-slate-200 rounded-xl font-mono text-lg font-bold outline-none focus:border-blue-500"
                    placeholder="e.g. 91"
                    autoFocus
                  />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <button
                onClick={applyCountryCode}
                className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200"
              >
                Apply Code to Local Numbers
              </button>
              <button
                onClick={skipCountryCode}
                className="w-full py-3 text-slate-500 hover:bg-slate-50 rounded-xl font-medium transition-colors"
              >
                Skip (Import As Is)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
