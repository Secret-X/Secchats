export function AccountPrivacy() {
  return (
    <details className="panel account-guide">
      <summary>Account privacy in WhatsApp</summary>
      <p>
        Blur and the curtain only affect this screen. SECCHATS doesn’t read or change your account
        settings.
      </p>
      <ol>
        <li>
          Open <strong>Settings → Privacy</strong> in WhatsApp Web. If an option is missing, use
          WhatsApp on your phone.
        </li>
        <li>
          In <strong>Last seen and online</strong>, choose who can see your activity. To hide both,
          choose <strong>Nobody</strong> for last seen and match online visibility to last seen. You
          may also stop seeing other people’s activity.
        </li>
        <li>
          Turn off <strong>Read receipts</strong> to stop exchanging blue ticks in individual chats.
          Group read receipts and voice message play receipts still apply.
        </li>
      </ol>
      <p>To undo a change, return to the same menu and restore your previous choice.</p>
      <a href="https://faq.whatsapp.com/3307102709559968" rel="noreferrer" target="_blank">
        WhatsApp privacy help (opens in a new tab)
      </a>
    </details>
  );
}
