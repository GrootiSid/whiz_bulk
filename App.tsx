
import React, { useState, useEffect } from 'react';
import { Campaign, AppView } from './types';
import { Dashboard } from './components/Dashboard';
import { CampaignView } from './components/CampaignView';
import { useLocalStorage } from './hooks/useLocalStorage';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>('dashboard');
  const [campaigns, setCampaigns] = useLocalStorage<Campaign[]>('whizbulk_campaigns', []);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);

  // Migration for old single-campaign users
  useEffect(() => {
    const oldContacts = localStorage.getItem('whizbulk_contacts');
    if (oldContacts) {
      const contacts = JSON.parse(oldContacts);
      if (contacts.length > 0 && campaigns.length === 0) {
        const migrated: Campaign = {
          id: crypto.randomUUID(),
          name: "Imported Campaign",
          description: "Migrated from previous version",
          template: "Hi {{name}}!",
          contacts: contacts,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          status: 'draft'
        };
        setCampaigns([migrated]);
        localStorage.removeItem('whizbulk_contacts'); // Cleanup
      }
    }
  }, []);

  const handleCreateCampaign = (name: string, description: string) => {
    const newCampaign: Campaign = {
      id: crypto.randomUUID(),
      name,
      description,
      template: "Hi {{name}}!",
      contacts: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: 'draft'
    };
    setCampaigns(prev => [...prev, newCampaign]);
    setActiveCampaignId(newCampaign.id);
    setView('campaign');
  };

  const handleDeleteCampaign = (id: string) => {
    setCampaigns(prev => prev.filter(c => c.id !== id));
    if (activeCampaignId === id) {
      setActiveCampaignId(null);
      setView('dashboard');
    }
  };

  const handleUpdateCampaign = (updated: Campaign) => {
    setCampaigns(prev => prev.map(c => c.id === updated.id ? updated : c));
  };

  const handleSelectCampaign = (id: string) => {
    setActiveCampaignId(id);
    setView('campaign');
  };

  const activeCampaign = campaigns.find(c => c.id === activeCampaignId);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      {view === 'dashboard' && (
        <Dashboard 
          campaigns={campaigns}
          onCreateCampaign={handleCreateCampaign}
          onSelectCampaign={handleSelectCampaign}
          onDeleteCampaign={handleDeleteCampaign}
        />
      )}

      {view === 'campaign' && activeCampaign && (
        <CampaignView 
          campaign={activeCampaign}
          onUpdateCampaign={handleUpdateCampaign}
          onBack={() => setView('dashboard')}
        />
      )}
    </div>
  );
};

export default App;
