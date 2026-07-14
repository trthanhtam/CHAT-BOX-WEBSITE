/**
 * Embeddable AI Chatbox Widget
 * Self-contained script for creating a custom chatbot on any website.
 */

(function () {
  // Target container ID
  const CONTAINER_ID = 'ai-chatbox-root';
  
  // Default Configurations
  const defaultConfig = {
    apiKey: '',
    botName: 'AI Assistant',
    welcomeMessage: 'Xin chào! Tôi có thể giúp gì cho bạn?',
    themeColor: '#3b82f6',
    themeMode: 'light', // 'light' | 'dark'
    systemInstruction: 'You are a helpful and polite AI assistant. Answer in the language the user speaks, keeping answers concise and well-structured.',
    placeholder: 'Nhập tin nhắn của bạn...',
    avatar: '', // URL or base64. If empty, uses default SVG icon
    position: 'right', // 'right' | 'left'
    allowKeyEdit: true,
  };

  // State Management
  let config = { ...defaultConfig };
  let isOpen = false;
  let chatHistory = [];
  let isGenerating = false;

  // Custom Markdown Parser
  function parseMarkdown(text) {
    if (!text) return '';
    
    // HTML Escape to prevent XSS
    let escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    
    // Code blocks: ```javascript ... ```
    escaped = escaped.replace(/```(\w*)\r?\n([\s\S]*?)```/g, function(match, lang, code) {
      const language = lang || 'code';
      return `<div class="ai-chatbox-code-block">
        <div class="ai-chatbox-code-header">
          <span>${language}</span>
          <button class="ai-chatbox-copy-btn" onclick="window.AIChatbox.copyCode(this)">Copy</button>
        </div>
        <pre class="ai-chatbox-pre"><code>${code.trim()}</code></pre>
      </div>`;
    });
    
    // Inline code: `code`
    escaped = escaped.replace(/`([^`\n]+)`/g, '<code class="ai-chatbox-inline-code">$1</code>');
    
    // Bold: **text**
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // Italic: *text*
    escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Bullet Lists: - item or * item
    // Split by block first to isolate lists
    const lines = escaped.split('\n');
    let inList = false;
    let listHTML = '';
    const processedLines = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(/^\s*[-*]\s+(.+)$/);
      if (match) {
        if (!inList) {
          inList = true;
          listHTML = '<ul>';
        }
        listHTML += `<li>${match[1]}</li>`;
      } else {
        if (inList) {
          inList = false;
          listHTML += '</ul>';
          processedLines.push(listHTML);
          listHTML = '';
        }
        processedLines.push(line);
      }
    }
    if (inList) {
      listHTML += '</ul>';
      processedLines.push(listHTML);
    }

    escaped = processedLines.join('\n');

    // Paragraph splits (double newlines or standard newlines)
    const blocks = escaped.split(/\n\n+/);
    const formattedBlocks = blocks.map(block => {
      block = block.trim();
      if (!block) return '';
      if (block.startsWith('<div class="ai-chatbox-code-block"') || block.startsWith('<ul>')) {
        return block;
      }
      return `<p>${block.replace(/\n/g, '<br>')}</p>`;
    });
    
    return formattedBlocks.filter(b => b).join('');
  }

  // Inject Styles into document <head>
  function injectStyles() {
    const styleId = 'ai-chatbox-styles';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    // Dynamic color variations
    const primaryColor = config.themeColor;
    const hoverColor = adjustColorBrightness(primaryColor, -20);
    const shadowColor = hexToRgba(primaryColor, 0.25);

    styleEl.innerHTML = `
      #ai-chatbox-container {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 14px;
        line-height: 1.5;
        box-sizing: border-box;
        position: fixed;
        bottom: 24px;
        ${config.position === 'left' ? 'left: 24px;' : 'right: 24px;'}
        z-index: 999999;
        display: flex;
        flex-direction: column;
        align-items: ${config.position === 'left' ? 'flex-start' : 'flex-end'};
        --primary-color: ${primaryColor};
        --primary-hover: ${hoverColor};
        --primary-shadow: ${shadowColor};
        --border-radius: 16px;
      }

      /* Light Theme Variables */
      #ai-chatbox-container.theme-light {
        --bg-color: #ffffff;
        --text-color: #1f2937;
        --text-muted: #6b7280;
        --border-color: #f3f4f6;
        --header-text: #ffffff;
        --bot-msg-bg: #f3f4f6;
        --bot-msg-text: #1f2937;
        --user-msg-text: #ffffff;
        --input-bg: #ffffff;
        --input-border: #e5e7eb;
        --code-bg: #1f2937;
        --code-text: #f9fafb;
      }

      /* Dark Theme Variables */
      #ai-chatbox-container.theme-dark {
        --bg-color: #18181b;
        --text-color: #f4f4f5;
        --text-muted: #a1a1aa;
        --border-color: #27272a;
        --header-text: #ffffff;
        --bot-msg-bg: #27272a;
        --bot-msg-text: #f4f4f5;
        --user-msg-text: #ffffff;
        --input-bg: #18181b;
        --input-border: #3f3f46;
        --code-bg: #09090b;
        --code-text: #f4f4f5;
      }

      #ai-chatbox-container * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }

      /* Floating Bubble Button */
      .ai-chatbox-launcher {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background-color: var(--primary-color);
        box-shadow: 0 4px 20px var(--primary-shadow), 0 10px 30px rgba(0, 0, 0, 0.12);
        cursor: pointer;
        display: flex;
        justify-content: center;
        align-items: center;
        transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        border: none;
        outline: none;
      }

      .ai-chatbox-launcher:hover {
        transform: scale(1.08);
        background-color: var(--primary-hover);
        box-shadow: 0 6px 24px var(--primary-shadow), 0 12px 35px rgba(0, 0, 0, 0.16);
      }

      .ai-chatbox-launcher:active {
        transform: scale(0.95);
      }

      .ai-chatbox-launcher svg {
        width: 28px;
        height: 28px;
        fill: #ffffff;
        transition: transform 0.4s ease;
      }

      .ai-chatbox-launcher.active svg {
        transform: rotate(90deg);
      }

      /* Chat Window */
      .ai-chatbox-window {
        width: 380px;
        height: 560px;
        max-height: calc(100vh - 120px);
        max-width: calc(100vw - 48px);
        background-color: var(--bg-color);
        border-radius: var(--border-radius);
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.12), 0 4px 12px rgba(0, 0, 0, 0.05);
        border: 1px solid var(--border-color);
        margin-bottom: 16px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        transition: opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1), transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        transform-origin: ${config.position === 'left' ? 'bottom left' : 'bottom right'};
        opacity: 0;
        transform: scale(0.8) translateY(20px);
        pointer-events: none;
        display: none;
      }

      .ai-chatbox-window.active {
        opacity: 1;
        transform: scale(1) translateY(0);
        pointer-events: auto;
        display: flex;
      }

      /* Chat Header */
      .ai-chatbox-header {
        background-color: var(--primary-color);
        color: var(--header-text);
        padding: 16px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid var(--border-color);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
      }

      .ai-chatbox-bot-profile {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .ai-chatbox-avatar {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background-color: rgba(255, 255, 255, 0.2);
        display: flex;
        justify-content: center;
        align-items: center;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.3);
      }

      .ai-chatbox-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .ai-chatbox-avatar svg {
        width: 20px;
        height: 20px;
        fill: #ffffff;
      }

      .ai-chatbox-bot-info {
        display: flex;
        flex-direction: column;
      }

      .ai-chatbox-bot-name {
        font-weight: 600;
        font-size: 15px;
      }

      .ai-chatbox-status {
        font-size: 11px;
        opacity: 0.85;
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .ai-chatbox-status::before {
        content: '';
        display: inline-block;
        width: 6px;
        height: 6px;
        background-color: #10b981;
        border-radius: 50%;
      }

      .ai-chatbox-header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .ai-chatbox-header-btn {
        background: transparent;
        border: none;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        justify-content: center;
        align-items: center;
        transition: background-color 0.2s;
      }

      .ai-chatbox-header-btn:hover {
        background-color: rgba(255, 255, 255, 0.15);
      }

      .ai-chatbox-header-btn svg {
        width: 18px;
        height: 18px;
        fill: #ffffff;
      }

      /* Chat Messages Area */
      .ai-chatbox-messages {
        flex-grow: 1;
        overflow-y: auto;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        background-color: var(--bg-color);
        scrollbar-width: thin;
        scrollbar-color: var(--border-color) transparent;
      }

      .ai-chatbox-messages::-webkit-scrollbar {
        width: 5px;
      }

      .ai-chatbox-messages::-webkit-scrollbar-thumb {
        background-color: var(--border-color);
        border-radius: 10px;
      }

      .ai-chatbox-msg-wrapper {
        display: flex;
        gap: 8px;
        max-width: 85%;
      }

      .ai-chatbox-msg-wrapper.bot {
        align-self: flex-start;
      }

      .ai-chatbox-msg-wrapper.user {
        align-self: flex-end;
        justify-content: flex-end;
        max-width: 80%;
      }

      .ai-chatbox-msg-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background-color: var(--border-color);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        flex-shrink: 0;
      }

      .ai-chatbox-msg-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .ai-chatbox-msg-avatar svg {
        width: 15px;
        height: 15px;
        fill: var(--text-muted);
      }

      .ai-chatbox-bubble {
        padding: 10px 14px;
        border-radius: var(--border-radius);
        font-size: 13.5px;
        word-break: break-word;
      }

      .ai-chatbox-msg-wrapper.bot .ai-chatbox-bubble {
        background-color: var(--bot-msg-bg);
        color: var(--bot-msg-text);
        border-bottom-left-radius: 4px;
        border: 1px solid var(--border-color);
      }

      .ai-chatbox-msg-wrapper.user .ai-chatbox-bubble {
        background-color: var(--primary-color);
        color: var(--user-msg-text);
        border-bottom-right-radius: 4px;
      }

      .ai-chatbox-bubble p {
        margin-bottom: 8px;
      }

      .ai-chatbox-bubble p:last-child {
        margin-bottom: 0;
      }

      .ai-chatbox-bubble ul {
        margin-left: 18px;
        margin-bottom: 8px;
      }

      .ai-chatbox-bubble ul:last-child {
        margin-bottom: 0;
      }

      .ai-chatbox-bubble li {
        margin-bottom: 4px;
      }

      /* Inline Code & Code Blocks styling */
      .ai-chatbox-inline-code {
        font-family: Consolas, Monaco, "Andale Mono", monospace;
        background-color: var(--bot-msg-bg);
        border: 1px solid var(--border-color);
        padding: 2px 5px;
        border-radius: 4px;
        font-size: 0.9em;
      }

      .ai-chatbox-msg-wrapper.user .ai-chatbox-inline-code {
        background-color: rgba(255, 255, 255, 0.2);
        border: none;
        color: #ffffff;
      }

      .ai-chatbox-code-block {
        background-color: var(--code-bg);
        border-radius: 8px;
        margin: 8px 0;
        overflow: hidden;
        font-family: Consolas, Monaco, "Andale Mono", monospace;
        color: var(--code-text);
      }

      .ai-chatbox-code-header {
        background-color: rgba(255, 255, 255, 0.05);
        padding: 6px 12px;
        font-size: 11px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        text-transform: uppercase;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }

      .ai-chatbox-copy-btn {
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: #ffffff;
        padding: 2px 8px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 10px;
        transition: all 0.2s;
      }

      .ai-chatbox-copy-btn:hover {
        background-color: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.4);
      }

      .ai-chatbox-copy-btn.copied {
        background-color: #10b981;
        border-color: #10b981;
      }

      .ai-chatbox-pre {
        padding: 12px;
        overflow-x: auto;
        font-size: 12px;
      }

      .ai-chatbox-pre code {
        font-family: inherit;
        background: none;
        padding: 0;
        border: none;
      }

      /* Typing Indicator */
      .ai-chatbox-typing {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 10px;
      }

      .ai-chatbox-typing span {
        width: 6px;
        height: 6px;
        background-color: var(--text-muted);
        border-radius: 50%;
        display: inline-block;
        animation: ai-chatbox-bounce 1.4s infinite ease-in-out both;
      }

      .ai-chatbox-typing span:nth-child(1) { animation-delay: -0.32s; }
      .ai-chatbox-typing span:nth-child(2) { animation-delay: -0.16s; }

      @keyframes ai-chatbox-bounce {
        0%, 80%, 100% { transform: scale(0); }
        40% { transform: scale(1.0); }
      }

      /* Chat Footer */
      .ai-chatbox-footer {
        padding: 14px 16px;
        background-color: var(--input-bg);
        border-top: 1px solid var(--border-color);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .ai-chatbox-input-container {
        display: flex;
        align-items: flex-end;
        gap: 8px;
        border: 1px solid var(--input-border);
        border-radius: 20px;
        padding: 6px 6px 6px 14px;
        background-color: var(--input-bg);
        transition: border-color 0.2s, box-shadow 0.2s;
      }

      .ai-chatbox-input-container:focus-within {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 3px var(--primary-shadow);
      }

      .ai-chatbox-input-container textarea {
        flex-grow: 1;
        border: none;
        outline: none;
        background: transparent;
        color: var(--text-color);
        font-family: inherit;
        font-size: 13.5px;
        resize: none;
        max-height: 100px;
        min-height: 24px;
        height: 24px;
        line-height: 24px;
        padding: 0;
      }

      .ai-chatbox-send-btn {
        background-color: var(--primary-color);
        border: none;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        justify-content: center;
        align-items: center;
        flex-shrink: 0;
        transition: background-color 0.2s, transform 0.1s;
      }

      .ai-chatbox-send-btn:hover {
        background-color: var(--primary-hover);
      }

      .ai-chatbox-send-btn:active {
        transform: scale(0.9);
      }

      .ai-chatbox-send-btn svg {
        width: 16px;
        height: 16px;
        fill: #ffffff;
        transform: translate(1px, 0);
      }

      .ai-chatbox-branding {
        font-size: 10px;
        color: var(--text-muted);
        text-align: center;
        margin-top: 2px;
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 4px;
      }

      .ai-chatbox-branding a {
        color: var(--primary-color);
        text-decoration: none;
        font-weight: 500;
      }

      /* Alert/Warning for missing API Key */
      .ai-chatbox-key-alert {
        padding: 10px 14px;
        background-color: #fef3c7;
        color: #92400e;
        border: 1px solid #fde68a;
        border-radius: 8px;
        font-size: 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .ai-chatbox-key-alert input {
        padding: 6px 10px;
        border-radius: 4px;
        border: 1px solid #fcd34d;
        outline: none;
        font-size: 11px;
      }

      .ai-chatbox-key-alert button {
        background-color: #d97706;
        color: #ffffff;
        border: none;
        padding: 6px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }

      .ai-chatbox-key-alert button:hover {
        background-color: #b45309;
      }

      /* Fullscreen on Mobile */
      @media (max-width: 480px) {
        #ai-chatbox-container {
          bottom: 0 !important;
          right: 0 !important;
          left: 0 !important;
          width: 100% !important;
          height: 100% !important;
          align-items: flex-end !important;
        }

        .ai-chatbox-window {
          width: 100% !important;
          height: 100% !important;
          max-height: 100% !important;
          max-width: 100% !important;
          margin-bottom: 0 !important;
          border-radius: 0 !important;
          border: none !important;
        }

        .ai-chatbox-launcher {
          position: fixed;
          bottom: 16px;
          right: 16px;
          z-index: 9999999;
        }
        
        .ai-chatbox-launcher.active {
          display: none; /* Hide button when fullscreen chat is open */
        }
        
        .ai-chatbox-window.active {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          right: 0;
        }
      }
    `;
  }

  // Color Utility Helpers
  function adjustColorBrightness(hex, percent) {
    let R = parseInt(hex.substring(1, 3), 16);
    let G = parseInt(hex.substring(3, 5), 16);
    let B = parseInt(hex.substring(5, 7), 16);

    R = parseInt((R * (100 + percent)) / 100);
    G = parseInt((G * (100 + percent)) / 100);
    B = parseInt((B * (100 + percent)) / 100);

    R = R < 255 ? R : 255;
    G = G < 255 ? G : 255;
    B = B < 255 ? B : 255;

    R = R > 0 ? R : 0;
    G = G > 0 ? G : 0;
    B = B > 0 ? B : 0;

    const rHex = R.toString(16).padStart(2, '0');
    const gHex = G.toString(16).padStart(2, '0');
    const bHex = B.toString(16).padStart(2, '0');

    return `#${rHex}${gHex}${bHex}`;
  }

  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.substring(1, 3), 16);
    const g = parseInt(hex.substring(3, 5), 16);
    const b = parseInt(hex.substring(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Generate Default SVG Avatars
  const defaultBotSvg = `<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 16h-2v-2h2v2zm0-4h-2V7h2v7z"/></svg>`;
  const defaultUserSvg = `<svg viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`;

  // Create DOM Elements
  function createDOM() {
    let container = document.getElementById('ai-chatbox-container');
    if (container) {
      container.remove(); // Clean up existing
    }

    container = document.createElement('div');
    container.id = 'ai-chatbox-container';
    container.className = `theme-${config.themeMode}`;
    document.body.appendChild(container);

    // Chat Window HTML
    const avatarHtml = config.avatar 
      ? `<img src="${config.avatar}" alt="${config.botName}">` 
      : `<svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    const chatWindowHtml = `
      <div class="ai-chatbox-window" id="ai-chatbox-window">
        <div class="ai-chatbox-header">
          <div class="ai-chatbox-bot-profile">
            <div class="ai-chatbox-avatar">${avatarHtml}</div>
            <div class="ai-chatbox-bot-info">
              <span class="ai-chatbox-bot-name">${config.botName}</span>
              <span class="ai-chatbox-status">Online</span>
            </div>
          </div>
          <div class="ai-chatbox-header-actions">
            <button class="ai-chatbox-header-btn" id="ai-chatbox-reset-btn" title="Xóa lịch sử chat">
              <svg viewBox="0 0 24 24"><path d="M17.65 6.35A7.95 7.95 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
            </button>
            <button class="ai-chatbox-header-btn" id="ai-chatbox-close-btn" title="Đóng">
              <svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
            </button>
          </div>
        </div>
        <div class="ai-chatbox-messages" id="ai-chatbox-messages-area">
          <!-- Messages will load here -->
        </div>
        <div class="ai-chatbox-footer">
          <div id="ai-chatbox-key-alert-container"></div>
          <div class="ai-chatbox-input-container">
            <textarea id="ai-chatbox-textarea" placeholder="${config.placeholder}" rows="1"></textarea>
            <button class="ai-chatbox-send-btn" id="ai-chatbox-send-btn">
              <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
            </button>
          </div>
          <div class="ai-chatbox-branding">
            <span>Powered by</span>
            <a href="https://gemini.google.com" target="_blank">Gemini AI</a>
          </div>
        </div>
      </div>
      <button class="ai-chatbox-launcher" id="ai-chatbox-launcher-btn">
        <svg viewBox="0 0 24 24" id="ai-chatbox-launcher-icon"><path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z"/></svg>
      </button>
    `;

    container.innerHTML = chatWindowHtml;
  }

  // Setup Event Listeners
  function setupListeners() {
    const launcherBtn = document.getElementById('ai-chatbox-launcher-btn');
    const closeBtn = document.getElementById('ai-chatbox-close-btn');
    const resetBtn = document.getElementById('ai-chatbox-reset-btn');
    const sendBtn = document.getElementById('ai-chatbox-send-btn');
    const textarea = document.getElementById('ai-chatbox-textarea');

    launcherBtn.addEventListener('click', toggleChat);
    closeBtn.addEventListener('click', closeChat);
    resetBtn.addEventListener('click', resetChat);
    sendBtn.addEventListener('click', handleSend);

    textarea.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });

    textarea.addEventListener('input', function() {
      // Auto expand height
      this.style.height = '24px';
      this.style.height = (this.scrollHeight - 6) + 'px';
    });
  }

  // Show/Hide Chat
  function toggleChat() {
    isOpen = !isOpen;
    renderChatState();
  }

  // Open chat window
  function openChat() {
    isOpen = true;
    renderChatState();
  }

  // Close chat window
  function closeChat() {
    isOpen = false;
    renderChatState();
  }

  function renderChatState() {
    const windowEl = document.getElementById('ai-chatbox-window');
    const launcherBtn = document.getElementById('ai-chatbox-launcher-btn');
    const launcherIcon = document.getElementById('ai-chatbox-launcher-icon');

    if (!windowEl || !launcherBtn || !launcherIcon) return;

    if (isOpen) {
      windowEl.classList.add('active');
      launcherBtn.classList.add('active');
      // Change to close icon
      launcherIcon.innerHTML = `<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/>`;
      
      // Scroll to bottom and focus
      scrollToBottom();
      setTimeout(() => {
        const ta = document.getElementById('ai-chatbox-textarea');
        if (ta) ta.focus();
      }, 150);
    } else {
      windowEl.classList.remove('active');
      launcherBtn.classList.remove('active');
      // Restore speech bubble icon
      launcherIcon.innerHTML = `<path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z"/>`;
    }
  }

  // Load chat history from sessionStorage
  function loadHistory() {
    const cached = sessionStorage.getItem('ai_chatbox_history');
    if (cached) {
      try {
        chatHistory = JSON.parse(cached);
      } catch (e) {
        chatHistory = [];
      }
    } else {
      chatHistory = [];
    }
  }

  // Save chat history to sessionStorage
  function saveHistory() {
    sessionStorage.setItem('ai_chatbox_history', JSON.stringify(chatHistory));
  }

  // Render chat messages inside UI
  function renderMessages() {
    const area = document.getElementById('ai-chatbox-messages-area');
    if (!area) return;

    area.innerHTML = '';

    // Welcome Message (always first)
    appendMessageHTML({
      role: 'model',
      text: config.welcomeMessage
    }, false);

    chatHistory.forEach(msg => {
      appendMessageHTML(msg, false);
    });

    scrollToBottom();
  }

  // Append HTML element for a message
  function appendMessageHTML(msg, scroll = true) {
    const area = document.getElementById('ai-chatbox-messages-area');
    if (!area) return;

    const wrapper = document.createElement('div');
    wrapper.className = `ai-chatbox-msg-wrapper ${msg.role === 'user' ? 'user' : 'bot'}`;

    let avatarHtml = '';
    if (msg.role === 'model') {
      avatarHtml = config.avatar 
        ? `<div class="ai-chatbox-msg-avatar"><img src="${config.avatar}" alt="Avatar"></div>`
        : `<div class="ai-chatbox-msg-avatar">${defaultBotSvg}</div>`;
    }

    const bubbleHtml = `<div class="ai-chatbox-bubble">${msg.role === 'user' ? escapeHtml(msg.text) : parseMarkdown(msg.text)}</div>`;

    if (msg.role === 'model') {
      wrapper.innerHTML = avatarHtml + bubbleHtml;
    } else {
      wrapper.innerHTML = bubbleHtml;
    }

    area.appendChild(wrapper);

    if (scroll) {
      scrollToBottom();
    }
  }

  // Helper to escape simple HTML
  function escapeHtml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Scroll to bottom of message list
  function scrollToBottom() {
    const area = document.getElementById('ai-chatbox-messages-area');
    if (area) {
      area.scrollTop = area.scrollHeight;
    }
  }

  // Append typing indicator
  function showTypingIndicator() {
    const area = document.getElementById('ai-chatbox-messages-area');
    if (!area) return;

    let indicator = document.getElementById('ai-chatbox-typing-wrapper');
    if (indicator) return;

    indicator = document.createElement('div');
    indicator.id = 'ai-chatbox-typing-wrapper';
    indicator.className = 'ai-chatbox-msg-wrapper bot';

    const avatarHtml = config.avatar 
      ? `<div class="ai-chatbox-msg-avatar"><img src="${config.avatar}"></div>`
      : `<div class="ai-chatbox-msg-avatar">${defaultBotSvg}</div>`;

    indicator.innerHTML = avatarHtml + `
      <div class="ai-chatbox-bubble" style="padding: 4px 8px;">
        <div class="ai-chatbox-typing">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    `;

    area.appendChild(indicator);
    scrollToBottom();
  }

  // Remove typing indicator
  function removeTypingIndicator() {
    const indicator = document.getElementById('ai-chatbox-typing-wrapper');
    if (indicator) {
      indicator.remove();
    }
  }

  // Check API Key status and show config alert if needed
  function checkAPIKey() {
    const container = document.getElementById('ai-chatbox-key-alert-container');
    if (!container) return;

    if (!config.apiKey && config.allowKeyEdit) {
      container.innerHTML = `
        <div class="ai-chatbox-key-alert">
          <span>⚠️ Chatbox yêu cầu <strong>Gemini API Key</strong> để hoạt động. Vui lòng nhập API Key của bạn:</span>
          <div style="display: flex; gap: 8px;">
            <input type="password" id="ai-chatbox-key-input" placeholder="AIzaSy...">
            <button id="ai-chatbox-key-submit">Lưu</button>
          </div>
        </div>
      `;
      document.getElementById('ai-chatbox-key-submit').addEventListener('click', function() {
        const val = document.getElementById('ai-chatbox-key-input').value.trim();
        if (val) {
          config.apiKey = val;
          // Store key in localStorage so they don't have to keep entering it
          localStorage.setItem('ai_chatbox_user_key', val);
          checkAPIKey(); // Refresh
          
          // Notify config panel if dynamic update callback exists
          if (window.AIChatbox.onApiKeySaved) {
            window.AIChatbox.onApiKeySaved(val);
          }
        }
      });
    } else {
      container.innerHTML = '';
    }
  }

  // Reset Chat History
  function resetChat() {
    if (confirm('Bạn có chắc chắn muốn xóa toàn bộ lịch sử chat không?')) {
      chatHistory = [];
      saveHistory();
      renderMessages();
    }
  }

  // Handle send message logic
  async function handleSend() {
    const textarea = document.getElementById('ai-chatbox-textarea');
    const text = textarea.value.trim();
    if (!text || isGenerating) return;

    // Check if API Key is configured
    if (!config.apiKey) {
      alert('Vui lòng cấu hình Gemini API Key trước khi gửi tin nhắn.');
      return;
    }

    // Reset input height
    textarea.value = '';
    textarea.style.height = '24px';

    // Add user message to history & view
    const userMsg = { role: 'user', text };
    chatHistory.push(userMsg);
    saveHistory();
    appendMessageHTML(userMsg);

    // Call API
    await fetchResponse();
  }

  // Call Gemini API and receive model response
  async function fetchResponse() {
    isGenerating = true;
    showTypingIndicator();

    try {
      // Build system prompt and format messages for Gemini API structure
      const contents = [];
      
      // Let's only pass the last 10 messages to avoid large payload and context bloat
      const historyToPass = chatHistory.slice(-10);
      
      historyToPass.forEach(msg => {
        contents.push({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        });
      });

      const bodyData = {
        contents: contents,
        systemInstruction: {
          parts: [{ text: config.systemInstruction }]
        },
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        }
      };

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${config.apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `HTTP error! status: ${response.status}`);
      }

      const resJson = await response.json();
      const botText = resJson.candidates?.[0]?.content?.parts?.[0]?.text || 'Rất tiếc, tôi không thể xử lý câu trả lời này.';

      removeTypingIndicator();
      
      const botMsg = { role: 'model', text: botText };
      chatHistory.push(botMsg);
      saveHistory();
      appendMessageHTML(botMsg);

    } catch (error) {
      console.error('Lỗi khi gọi API Gemini:', error);
      removeTypingIndicator();
      
      const errMsg = { 
        role: 'model', 
        text: `❌ **Đã xảy ra lỗi:** ${error.message}\n\nVui lòng kiểm tra lại API Key hoặc kết nối mạng của bạn.` 
      };
      appendMessageHTML(errMsg);
    } finally {
      isGenerating = false;
    }
  }

  // Copy code utility triggered by code block buttons
  function copyCode(button) {
    const pre = button.parentElement.nextElementSibling;
    const code = pre.querySelector('code');
    if (!code) return;

    navigator.clipboard.writeText(code.innerText).then(() => {
      button.textContent = 'Copied!';
      button.classList.add('copied');
      setTimeout(() => {
        button.textContent = 'Copy';
        button.classList.remove('copied');
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy text: ', err);
    });
  }

  // Exposed API under window.AIChatbox
  window.AIChatbox = {
    init: function (userConfig = {}) {
      // Merge config
      config = { ...defaultConfig, ...userConfig };

      // Load user API key from localStorage if saved
      const savedKey = localStorage.getItem('ai_chatbox_user_key');
      if (savedKey && !config.apiKey) {
        config.apiKey = savedKey;
      }

      injectStyles();
      createDOM();
      setupListeners();
      loadHistory();
      renderMessages();
      checkAPIKey();
      
      // Auto-open helper or restore state if needed (closed by default)
      isOpen = false;
      renderChatState();
    },
    
    destroy: function () {
      const container = document.getElementById('ai-chatbox-container');
      if (container) {
        container.remove();
      }
      const styles = document.getElementById('ai-chatbox-styles');
      if (styles) {
        styles.remove();
      }
      isOpen = false;
      chatHistory = [];
    },

    open: openChat,
    close: closeChat,
    toggle: toggleChat,
    copyCode: copyCode,
    
    // Programmatic controls
    setApiKey: function(key) {
      config.apiKey = key;
      checkAPIKey();
    },

    onApiKeySaved: null // Hook for dashboard synchronization
  };

  // Auto initialize if config exists on load
  if (window.AIChatboxConfig) {
    window.AIChatbox.init(window.AIChatboxConfig);
  }

})();
