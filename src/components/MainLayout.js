import { useState } from 'react';
import Chat from './Chat';
import YouTubeDownloader from './YouTubeDownloader';
import './MainLayout.css';

const TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'youtube', label: 'YouTube Channel Download' },
];

export default function MainLayout({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('chat');

  return (
    <div className="main-layout">
      <nav className="main-nav">
        <div className="main-nav-tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`main-nav-tab${activeTab === tab.id ? ' active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="main-nav-user">
          <span className="main-nav-username">{user.username}</span>
          <button type="button" className="main-nav-logout" onClick={onLogout}>
            Log out
          </button>
        </div>
      </nav>
      <main className="main-content">
        {activeTab === 'chat' && (
          <Chat
            username={user.username}
            firstName={user.firstName}
            lastName={user.lastName}
            onLogout={onLogout}
            hideSidebarFooter
          />
        )}
        {activeTab === 'youtube' && <YouTubeDownloader />}
      </main>
    </div>
  );
}
