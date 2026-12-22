import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import { store } from '../store/store';
import { AdminApp } from '../features/admin/AdminApp';
import { markDeskPortal } from '../api/deskPortal';
import '../index.css';

markDeskPortal();

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Provider store={store}>
      <AdminApp
        onBackToStore={() => {
          window.location.assign('/');
        }}
      />
      <Toaster
        position="bottom-right"
        containerStyle={{
          zIndex: 2147483647,
        }}
        toastOptions={{
          duration: 3000,
          style: {
            background: '#0F172A',
            color: '#fff',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: 500,
            padding: '10px 16px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.4)',
            zIndex: 99999999,
          },
          success: {
            iconTheme: {
              primary: '#A44101',
              secondary: '#fff',
            },
          },
        }}
      />
    </Provider>
  </React.StrictMode>
);
