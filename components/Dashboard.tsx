
import React, { useState } from 'react';
import { Campaign } from '../types';

interface DashboardProps {
  campaigns: Campaign[];
  onCreateCampaign: (name: string, description: string) => void;
  onSelectCampaign: (id: string) => void;
  onDeleteCampaign: (id: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ 
  campaigns, 
  onCreateCampaign, 
  onSelectCampaign, 
  onDeleteCampaign 
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateCampaign(newName, newDesc);
    setNewName('');
    setNewDesc('');
    setIsCreating(false);
  };

  const totalContacts = campaigns.reduce((acc, c) => acc + c.contacts.length, 0);
  const totalSent = campaigns.reduce((acc, c) => acc + c.contacts.filter(cnt => cnt.status === 'sent').length, 0);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-12">
        <div>
          <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-2">
            <i className="fa-brands fa-whatsapp text-green-500"></i>
            WhizBulk
          </h1>
          <p className="text-slate-500">Dashboard & Campaign Overview</p>
        </div>
        <button 
          onClick={() => setIsCreating(true)}
          className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium shadow-lg hover:bg-blue-700 transition-all flex items-center gap-2"
        >
          <i className="fa-solid fa-plus"></i>
          New Campaign
        </button>
      </header>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div className="text-slate-400 text-sm font-medium mb-2">Total Campaigns</div>
          <div className="text-4xl font-bold text-slate-800">{campaigns.length}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div className="text-slate-400 text-sm font-medium mb-2">Total Contacts</div>
          <div className="text-4xl font-bold text-blue-600">{totalContacts}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div className="text-slate-400 text-sm font-medium mb-2">Messages Sent</div>
          <div className="text-4xl font-bold text-green-600">{totalSent}</div>
        </div>
      </div>

      {/* Create Modal/Inline Form */}
      {isCreating && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h2 className="text-xl font-bold mb-6">Create New Campaign</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Campaign Name</label>
                <input 
                  autoFocus
                  type="text" 
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="e.g. Summer Sale 2024"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description (Optional)</label>
                <textarea 
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
                  placeholder="Brief details about this campaign..."
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="flex-1 py-3 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={!newName.trim()}
                  className="flex-1 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Campaigns List */}
      <h2 className="text-xl font-bold text-slate-800 mb-6">Your Campaigns</h2>
      {campaigns.length === 0 ? (
        <div className="text-center py-20 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
          <div className="text-6xl text-slate-300 mb-4"><i className="fa-solid fa-rocket"></i></div>
          <h3 className="text-xl font-medium text-slate-600">No campaigns yet</h3>
          <p className="text-slate-400 mt-2">Create your first campaign to get started!</p>
          <button 
            onClick={() => setIsCreating(true)}
            className="mt-6 px-6 py-2 bg-white border border-slate-300 rounded-lg text-slate-600 hover:border-blue-400 hover:text-blue-600 transition-all"
          >
            Create Campaign
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {campaigns.map(campaign => (
            <div 
              key={campaign.id}
              onClick={() => onSelectCampaign(campaign.id)}
              className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group relative"
            >
              <div className="flex justify-between items-start mb-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                  campaign.status === 'completed' ? 'bg-green-100 text-green-600' : 'bg-blue-100 text-blue-600'
                }`}>
                  <i className={`fa-solid ${campaign.status === 'completed' ? 'fa-check' : 'fa-paper-plane'}`}></i>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    if(confirm('Delete this campaign?')) onDeleteCampaign(campaign.id);
                  }}
                  className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                >
                  <i className="fa-solid fa-trash"></i>
                </button>
              </div>
              
              <h3 className="text-lg font-bold text-slate-800 mb-1 group-hover:text-blue-600 transition-colors truncate">
                {campaign.name}
              </h3>
              <p className="text-sm text-slate-500 mb-6 line-clamp-2 h-10">
                {campaign.description || "No description"}
              </p>

              <div className="flex items-center justify-between text-xs font-medium text-slate-400 bg-slate-50 p-3 rounded-lg">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-users"></i>
                  {campaign.contacts.length} Contacts
                </div>
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-check-circle text-green-500"></i>
                  {campaign.contacts.filter(c => c.status === 'sent').length} Sent
                </div>
              </div>
              
              <div className="mt-4 text-[10px] text-slate-300 text-right">
                Updated {new Date(campaign.updatedAt).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
