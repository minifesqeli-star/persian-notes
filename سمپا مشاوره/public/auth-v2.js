/* SamPa web entry, registration and sign-in */
(function () {
  "use strict";

  var TOKEN_KEY = "sampa.consult.token";
  var PHONE_RE = /^09\d{9}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PASSWORD_MIN = 8;
  var RESEND_SECONDS = 60;

  var ICONS = {
    phone:
      '<svg class="av-ic" width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M12.0516 2C13.7318 1.99999 15.0627 1.99997 16.1043 2.14245C17.1762 2.28908 18.0438 2.59803 18.728 3.29418C19.4122 3.99033 19.7159 4.87308 19.86 5.9637C20 7.02342 20 8.37752 20 10.087V10.0871V13.913V13.913C20 15.6225 20 16.9766 19.86 18.0363C19.7159 19.1269 19.4122 20.0097 18.728 20.7058C18.0438 21.402 17.1762 21.7109 16.1043 21.8575C15.0627 22 13.7318 22 12.0517 22H12.0516H11.9484H11.9483C10.2681 22 8.93729 22 7.89575 21.8575C6.82382 21.7109 5.95621 21.402 5.27199 20.7058C4.58778 20.0097 4.28413 19.1269 4.14001 18.0363C3.99998 16.9766 3.99999 15.6225 4 13.913V13.9129V10.087V10.087C3.99999 8.3775 3.99998 7.02343 4.14001 5.9637C4.28413 4.87308 4.58778 3.99033 5.27199 3.29418C5.95621 2.59803 6.82382 2.28908 7.89575 2.14245C8.93731 1.99997 10.2682 1.99999 11.9484 2H11.9484H12.0516H12.0516Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M8.57129 18.5112C8.57129 18.1258 8.87829 17.8135 9.257 17.8135H14.7427C15.1214 17.8135 15.4284 18.1258 15.4284 18.5112C15.4284 18.8965 15.1214 19.2088 14.7427 19.2088H9.257C8.87829 19.2088 8.57129 18.8965 8.57129 18.5112Z" fill="currentColor"></path></svg>',
    mail:
      '<svg class="av-ic" width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M14.2 3H9.8C5.65164 3 3.57746 3 2.28873 4.31802C1 5.63604 1 7.75736 1 12C1 16.2426 1 18.364 2.28873 19.682C3.57746 21 5.65164 21 9.8 21H14.2C18.3484 21 20.4225 21 21.7113 19.682C23 18.364 23 16.2426 23 12C23 7.75736 23 5.63604 21.7113 4.31802C20.4225 3 18.3484 3 14.2 3Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M19.1284 8.034C19.4784 7.74231 19.5257 7.22209 19.234 6.87206C18.9423 6.52204 18.4221 6.47474 18.0721 6.76643L15.6973 8.74542C14.671 9.60063 13.9585 10.1925 13.357 10.5794C12.7747 10.9539 12.3798 11.0796 12.0002 11.0796C11.6206 11.0796 11.2258 10.9539 10.6435 10.5794C10.0419 10.1925 9.32941 9.60063 8.30315 8.74542L5.92837 6.76643C5.57834 6.47474 5.05812 6.52204 4.76643 6.87206C4.47474 7.22209 4.52204 7.74231 4.87206 8.034L7.28821 10.0475C8.2632 10.86 9.05344 11.5185 9.75091 11.9671C10.4775 12.4344 11.185 12.7296 12.0002 12.7296C12.8154 12.7296 13.523 12.4344 14.2495 11.9671C14.947 11.5185 15.7372 10.86 16.7122 10.0474L19.1284 8.034Z" fill="currentColor"></path></svg>',
    mailBtn:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M14.2 3H9.8C5.65164 3 3.57746 3 2.28873 4.31802C1 5.63604 1 7.75736 1 12C1 16.2426 1 18.364 2.28873 19.682C3.57746 21 5.65164 21 9.8 21H14.2C18.3484 21 20.4225 21 21.7113 19.682C23 18.364 23 16.2426 23 12C23 7.75736 23 5.63604 21.7113 4.31802C20.4225 3 18.3484 3 14.2 3Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M19.1284 8.034C19.4784 7.74231 19.5257 7.22209 19.234 6.87206C18.9423 6.52204 18.4221 6.47474 18.0721 6.76643L15.6973 8.74542C14.671 9.60063 13.9585 10.1925 13.357 10.5794C12.7747 10.9539 12.3798 11.0796 12.0002 11.0796C11.6206 11.0796 11.2258 10.9539 10.6435 10.5794C10.0419 10.1925 9.32941 9.60063 8.30315 8.74542L5.92837 6.76643C5.57834 6.47474 5.05812 6.52204 4.76643 6.87206C4.47474 7.22209 4.52204 7.74231 4.87206 8.034L7.28821 10.0475C8.2632 10.86 9.05344 11.5185 9.75091 11.9671C10.4775 12.4344 11.185 12.7296 12.0002 12.7296C12.8154 12.7296 13.523 12.4344 14.2495 11.9671C14.947 11.5185 15.7372 10.86 16.7122 10.0474L19.1284 8.034Z" fill="currentColor"></path></svg>',
    user:
      '<svg class="av-ic" width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M20 17.5C20 19.9853 20 22 12 22C4 22 4 19.9853 4 17.5C4 15.0147 7.58172 13 12 13C16.4183 13 20 15.0147 20 17.5Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><circle cx="12" cy="6" r="4" fill="currentColor"></circle></svg>',
    lock:
      '<svg class="av-ic" width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M2 16C2 13.1716 2 11.7574 2.87868 10.8787C3.75736 10 5.17157 10 8 10H16C18.8284 10 20.2426 10 21.1213 10.8787C22 11.7574 22 13.1716 22 16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22H8C5.17157 22 3.75736 22 2.87868 21.1213C2 20.2426 2 18.8284 2 16Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M6.75 8C6.75 5.10051 9.10051 2.75 12 2.75C14.8995 2.75 17.25 5.10051 17.25 8V10.0036C17.8174 10.0089 18.3135 10.022 18.75 10.0546V8C18.75 4.27208 15.7279 1.25 12 1.25C8.27208 1.25 5.25 4.27208 5.25 8V10.0546C5.68651 10.022 6.18264 10.0089 6.75 10.0036V8Z" fill="currentColor"></path></svg>',
    eye:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M2 12C2 13.6394 2.42496 14.1915 3.27489 15.2957C4.97196 17.5004 7.81811 20 12 20C16.1819 20 19.028 17.5004 20.7251 15.2957C21.575 14.1915 22 13.6394 22 12C22 10.3606 21.575 9.80853 20.7251 8.70433C19.028 6.49956 16.1819 4 12 4C7.81811 4 4.97196 6.49956 3.27489 8.70433C2.42496 9.80853 2 10.3606 2 12Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z" fill="currentColor"></path></svg>',
    eyeOff:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M15.2209 12.3981C14.2784 12.7691 13.209 12.9999 12 12.9999V17.4999C12.5523 17.4999 13 17.0522 13 16.4999V14.9556C13.772 14.8865 14.4974 14.739 15.1764 14.5308L16.1618 16.0453C16.463 16.5083 17.0825 16.6393 17.5454 16.3381C18.0083 16.0369 18.1394 15.4175 17.8382 14.9546L17.0558 13.7521C17.757 13.3813 18.3885 12.9515 18.9527 12.4957L19.7929 13.3359C20.1834 13.7264 20.8166 13.7264 21.2071 13.3359C21.5976 12.9454 21.5976 12.3122 21.2071 11.9217L20.4097 11.1242C21.1521 10.3161 21.7181 9.51478 22.1207 8.86862C22.384 8.44602 22.5799 8.08584 22.7116 7.82768C22.7775 7.69849 22.8274 7.59452 22.8619 7.52066C22.8791 7.48372 22.8924 7.45428 22.902 7.43296L22.9134 7.40711L22.917 7.39889L22.9191 7.39387C23.1367 6.88624 22.9015 6.29836 22.3939 6.0808C21.8864 5.8633 21.2985 6.09868 21.0809 6.60603L21.0759 6.61722C21.0706 6.62902 21.0617 6.64866 21.0492 6.67556C21.0241 6.72937 20.9844 6.8121 20.9299 6.91904C20.8207 7.13313 20.6526 7.44286 20.4233 7.81094C19.9628 8.54999 19.2652 9.50833 18.3156 10.3997C17.4746 11.1891 16.4469 11.9156 15.2209 12.3981Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M2.91858 6.60489C2.70062 6.09808 2.11327 5.86348 1.60603 6.08087C1.0984 6.29843 0.863613 6.88714 1.08117 7.39477L1.0816 7.39577L1.08267 7.39826L1.08566 7.40514L1.09505 7.42643C1.10282 7.44391 1.11363 7.46789 1.12752 7.49796C1.15529 7.55808 1.19539 7.64259 1.2481 7.74801C1.35345 7.9587 1.5096 8.25381 1.71879 8.60525C2.12772 9.29225 2.74529 10.2045 3.59029 11.1243L2.79285 11.9217C2.40232 12.3123 2.40232 12.9454 2.79285 13.336C3.18337 13.7265 3.81654 13.7265 4.20706 13.336L5.04746 12.4956C5.61245 12.9518 6.24405 13.3816 6.94417 13.7522L6.16177 14.9546C5.86056 15.4175 5.99165 16.037 6.45457 16.3382C6.91748 16.6394 7.53693 16.5083 7.83814 16.0454L8.82334 14.5313C9.50014 14.7388 10.2253 14.8866 11 14.9558V16.5C11 17.0523 11.4477 17.5 12 17.5V13C9.25227 13 7.18102 11.8014 5.69633 10.4112C5.68823 10.4033 5.68003 10.3956 5.67173 10.3881C5.47324 10.2011 5.28532 10.0108 5.10775 9.81956C4.35439 9.00826 3.80137 8.1938 3.43737 7.58228C3.25594 7.27747 3.12302 7.02571 3.03696 6.85358C2.99397 6.7676 2.96278 6.70172 2.94319 6.6593C2.93339 6.63809 2.92651 6.62277 2.9225 6.61376L2.91858 6.60489ZM1.08117 7.39477L1.99995 7.00001C1.08081 7.39393 1.08117 7.39477 1.08117 7.39477Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"></path></svg>',
    arrow:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M20.75 12C20.75 11.5858 20.4142 11.25 20 11.25H10.75V12.75H20C20.4142 12.75 20.75 12.4142 20.75 12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M10.75 18C10.75 18.3034 10.5673 18.5768 10.287 18.6929C10.0068 18.809 9.68417 18.7449 9.46967 18.5304L3.46967 12.5304C3.32902 12.3897 3.25 12.1989 3.25 12C3.25 11.8011 3.32902 11.6103 3.46967 11.4697L9.46967 5.46969C9.68417 5.25519 10.0068 5.19103 10.287 5.30711C10.5673 5.4232 10.75 5.69668 10.75 6.00002V18Z" fill="currentColor"></path></svg>',
    check:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M16.0303 8.96967C16.3232 9.26256 16.3232 9.73744 16.0303 10.0303L11.0303 15.0303C10.7374 15.3232 10.2626 15.3232 9.96967 15.0303L7.96967 13.0303C7.67678 12.7374 7.67678 12.2626 7.96967 11.9697C8.26256 11.6768 8.73744 11.6768 9.03033 11.9697L10.5 13.4393L12.7348 11.2045L14.9697 8.96967C15.2626 8.67678 15.7374 8.67678 16.0303 8.96967Z" fill="currentColor"></path></svg>',
    alert:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M12 6.25C12.4142 6.25 12.75 6.58579 12.75 7V13C12.75 13.4142 12.4142 13.75 12 13.75C11.5858 13.75 11.25 13.4142 11.25 13V7C11.25 6.58579 11.5858 6.25 12 6.25Z" fill="currentColor"></path><path d="M12 17C12.5523 17 13 16.5523 13 16C13 15.4477 12.5523 15 12 15C11.4477 15 11 15.4477 11 16C11 16.5523 11.4477 17 12 17Z" fill="currentColor"></path></svg>',
    moon:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C10.8358 22 9.71801 21.801 8.67887 21.4353C8.24138 20.3767 8 19.2165 8 18C8 15.7787 8.80467 13.7455 10.1384 12.1757C11.31 13.8814 13.2744 15 15.5 15C17.8615 15 19.9289 13.7406 21.0672 11.8568C21.3065 11.4608 22 11.5373 22 12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"></path><path d="M2 12C2 16.3586 4.78852 20.0659 8.67887 21.4353C8.24138 20.3768 8 19.2166 8 18C8 15.7788 8.80467 13.7455 10.1384 12.1758C9.42027 11.1303 9 9.86422 9 8.5C9 6.13845 10.2594 4.07105 12.1432 2.93276C12.5392 2.69347 12.4627 2 12 2C6.47715 2 2 6.47715 2 12Z" fill="currentColor"></path></svg>',
    sun:
      '<svg width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" color="var(--solar-color, currentColor)" stroke-width="var(--solar-stroke-width, 1.5)" aria-hidden="true"><g style="color:var(--solar-secondary-color, currentColor);opacity:var(--solar-secondary-opacity, 0.5)"><path d="M4.39936 4.39838C4.69225 4.10549 5.16712 4.10549 5.46002 4.39838L5.85285 4.79122C6.14575 5.08411 6.14575 5.55898 5.85285 5.85188C5.55996 6.14477 5.08509 6.14477 4.79219 5.85188L4.39936 5.45904C4.10646 5.16615 4.10646 4.69127 4.39936 4.39838Z" fill="currentColor"></path><path d="M19.6019 4.39864C19.8948 4.69153 19.8948 5.16641 19.6019 5.4593L19.209 5.85214C18.9161 6.14503 18.4413 6.14503 18.1484 5.85214C17.8555 5.55924 17.8555 5.08437 18.1484 4.79148L18.5412 4.39864C18.8341 4.10575 19.309 4.10575 19.6019 4.39864Z" fill="currentColor"></path><path d="M18.1484 18.1474C18.4413 17.8545 18.9161 17.8545 19.209 18.1474L19.6019 18.5402C19.8948 18.8331 19.8948 19.308 19.6019 19.6009C19.309 19.8938 18.8341 19.8938 18.5412 19.6009L18.1484 19.2081C17.8555 18.9152 17.8555 18.4403 18.1484 18.1474Z" fill="currentColor"></path><path d="M5.85285 18.1477C6.14575 18.4406 6.14575 18.9154 5.85286 19.2083L5.46002 19.6012C5.16712 19.8941 4.69225 19.8941 4.39936 19.6012C4.10646 19.3083 4.10646 18.8334 4.39936 18.5405L4.79219 18.1477C5.08509 17.8548 5.55996 17.8548 5.85285 18.1477Z" fill="currentColor"></path></g><path d="M18 12C18 15.3137 15.3137 18 12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12Z" fill="currentColor"></path><path d="M12 1.25C12.4142 1.25 12.75 1.58579 12.75 2V3C12.75 3.41421 12.4142 3.75 12 3.75C11.5858 3.75 11.25 3.41421 11.25 3V2C11.25 1.58579 11.5858 1.25 12 1.25ZM1.25 12C1.25 11.5858 1.58579 11.25 2 11.25H3C3.41421 11.25 3.75 11.5858 3.75 12C3.75 12.4142 3.41421 12.75 3 12.75H2C1.58579 12.75 1.25 12.4142 1.25 12ZM20.25 12C20.25 11.5858 20.5858 11.25 21 11.25H22C22.4142 11.25 22.75 11.5858 22.75 12C22.75 12.4142 22.4142 12.75 22 12.75H21C20.5858 12.75 20.25 12.4142 20.25 12ZM12 20.25C12.4142 20.25 12.75 20.5858 12.75 21V22C12.75 22.4142 12.4142 22.75 12 22.75C11.5858 22.75 11.25 22.4142 11.25 22V21C11.25 20.5858 11.5858 20.25 12 20.25Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"></path></svg>',
  };

  var BRAND_SVG =
    '<svg viewBox="0 0 187 105" fill="currentColor" aria-hidden="true"><path d="M1 44C1 26 5 18 15 5C20 -2 25 0 24 6L23 31Q22 41 28 41Q40 41 47 35Q51 32 52 37Q53 41 58 41H62L71 24C80 28 93 23 107 41Q126 41 132 35Q136 32 138 37Q139 42 144 41Q148 41 152 36Q156 33 157 38Q159 42 163 41Q168 41 167 33Q167 27 173 29C180 33 186 51 185 60C184 77 165 80 157 71Q142 81 131 69Q120 78 109 68Q97 77 84 75H65Q56 75 55 65C38 81 1 82 1 44"/><rect x="17" y="81" rx="2.5" width="10" height="9" fill="var(--av-accent)"/><rect x="30" y="87" rx="2" width="10" height="9"/><rect x="43" y="93" rx="2" width="10" height="9"/><text x="185" y="96" font-size="18" font-weight="950" stroke="currentColor" stroke-width="1.1">مشاوره</text></svg>';

  var shell = null;
  var pane = null;
  var foot = null;
  var active = false;
  var route = null;
  var lastHash = "";
  var resendTimer = null;
  var verifyAutoTimer = null;
  var features = {
    emailVerification: "unavailable",
    phoneVerification: false,
    loaded: false,
    deferName: false,
  };
  var appTitle = document.title;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function normalizeDigit(d) {
    var fa = "۰۱۲۳۴۵۶۷۸۹".indexOf(d);
    if (fa >= 0) return String(fa);
    var ar = "٠١٢٣٤٥٦٧٨٩".indexOf(d);
    if (ar >= 0) return String(ar);
    return d;
  }
  function onlyDigits(text) {
    return String(text || "")
      .split("")
      .map(normalizeDigit)
      .join("")
      .replace(/\D/g, "");
  }
  function normalizePhone(text) {
    var raw=String(text || "").split("").map(normalizeDigit).join("").trim();
    if (!/^[+\d\s()-]*$/.test(raw)) return "";
    var digits = raw.replace(/\D/g, "");
    if (digits.indexOf("0098") === 0) digits = digits.slice(4);
    else if (digits.indexOf("98") === 0) digits = digits.slice(2);
    if (digits.length === 10 && digits.charAt(0) === "9") digits = "0" + digits;
    return digits;
  }
  function faDigits(text) {
    return String(text || "").replace(/[0-9]/g, function (d) {
      return "۰۱۲۳۴۵۶۷۸۹".charAt(Number(d));
    });
  }
  function faNum(n) {
    return Number(n).toLocaleString("fa-IR");
  }
  function mmss(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return faNum(m) + ":" + faNum(s).padStart(2, "۰");
  }

  function newSignup() {
    return {
      method: features.phoneVerification === true ? "phone" : "email",
      methodInteracted: false,
      stage: "contact",
      phone: sessionStorage.getItem("sampa.signupPhone") || "",
      email: "",
      code: "",
      name: sessionStorage.getItem("sampa.signupName") || "",
      password: "",
      confirm: "",
      phoneProof: "",
      emailProof: "",
      showPw: false,
      showConfirm: false,
      busy: false,
      banner: null,
      codeError: "",
      resendIn: 0,
      errors: {},
    };
  }
  function newLogin() {
    return {
      email: "",
      password: "",
      showPw: false,
      busy: false,
      banner: null,
      errors: {},
    };
  }
  function newReset() {
    return {
      stage: "email",
      email: "",
      code: "",
      password: "",
      confirm: "",
      showPw: false,
      showConfirm: false,
      busy: false,
      banner: null,
      codeError: "",
      resendIn: 0,
      errors: {},
    };
  }
  var S = {
    route: "signup",
    signup: newSignup(),
    login: newLogin(),
    reset: newReset(),
  };

  function api(path, body) {
    var t = sessionStorage.getItem(TOKEN_KEY);
    var headers = {};
    if (t) headers.Authorization = "Bearer " + t;
    if (body) headers["Content-Type"] = "application/json";
    return fetch("/api/" + path, {
      method: body ? "POST" : "GET",
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
    })
      .catch(function () {
        throw new Error("ارتباط با سرور برقرار نشد. اینترنت را بررسی کن و دوباره تلاش کن.");
      })
      .then(function (r) {
        return r
          .json()
          .catch(function () {
            throw new Error("پاسخ سرور قابل خواندن نیست. دوباره تلاش کن.");
          })
          .then(function (j) {
            if (!r.ok) throw new Error((j && j.error) || "عملیات انجام نشد");
            return j;
          });
      });
  }

  // Private entry documents have their own URL. Keep old bookmarked fragments working.
  var openingPanel = false;
  function openPanel() {
    // The route poll can run again before a slow navigation commits.
    if (openingPanel) return;
    openingPanel = true;
    location.replace("/app/" + location.search);
  }
  function entryMode() {
    return /^\/app\/(login|signup)\/$/.exec(location.pathname)?.[1];
  }
  function authHash() {
    var mode = entryMode();
    return mode ? "#/" + mode : location.hash;
  }
  function authIntent() {
    var state = history.state;
    return state && state.sampaAuthIntent;
  }
  function markAuthIntent(intent) {
    history.replaceState(Object.assign({}, history.state, { sampaAuthIntent: intent }), "", location.href);
  }
  function switchMode(mode) {
    lastHash = "#/" + mode;
    // Keep an explicit continuation in this history entry and across form tabs,
    // but do not mute a later independent visit to the web entry.
    if (entryMode() !== mode) {
      var intent = authIntent();
      history.pushState(intent ? { sampaAuthIntent: intent } : null, "", "/app/" + mode + "/" + location.search);
    }
    document.title = mode === "login" ? "ورود | سمپا مشاوره" : "ثبت‌نام | سمپا مشاوره";
  }
  function isAuthHash(hash) {
    return hash === "#/signup" || hash === "#/login";
  }
  function routeFromHash(hash) {
    if (hash === "#/signup") return "signup";
    if (hash === "#/login") return "login";
    return "";
  }

  function iconNameForMethod(method) {
    return method === "phone" ? ICONS.phone : ICONS.mail;
  }

  function bannerHtml(banner) {
    if (!banner) return '<div class="av-banner-slot" aria-hidden="true"></div>';
    return (
      '<div class="av-banner-slot"><div class="av-banner' +
      (banner.tone === "ok" ? " ok" : "") +
      '" role="' +
      (banner.tone === "ok" ? "status" : "alert") +
      '">' +
      (banner.tone === "ok" ? ICONS.check : ICONS.alert) +
      "<span>" +
      esc(banner.text) +
      "</span></div></div>"
    );
  }
  function fieldErrorHtml(errors, key, id) {
    if (!errors || !errors[key]) return "";
    return (
      '<p id="' + id + '-error" class="av-error" role="alert">' +
      ICONS.alert +
      "<span>" +
      esc(errors[key]) +
      "</span></p>"
    );
  }

  function progressHtml(current, total) {
    var bars = "";
    for (var i = 0; i < total; i++) {
      bars += '<i class="' + (i < current ? "on" : "") + '"></i>';
    }
    return (
      '<div class="av-progress-row">' +
      '<span class="av-progress-text">مرحله ' +
      faNum(current) +
      " از " +
      faNum(total) +
      "</span>" +
      '<div class="av-bars" aria-hidden="true">' +
      bars +
      "</div></div>"
    );
  }

  function eyeCrossed() {
    return ICONS.eye.replace("</svg>", '<path d="M4 4L20 20" stroke="var(--av-field-bg)" stroke-width="4.5" stroke-linecap="round"/><path d="M4 4L20 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>');
  }
  function togglePassword(scope, key, inputId, target) {
    scope[key] = !scope[key];
    var input = pane.querySelector("#" + inputId);
    if (!input) return;
    input.type = scope[key] ? "text" : "password";
    target.setAttribute("aria-pressed", String(scope[key]));
    target.setAttribute("aria-label", (scope[key] ? "پنهان کردن" : "نمایش") + (key === "showConfirm" ? " تکرار رمز" : " رمز"));
    target.innerHTML = scope[key] ? eyeCrossed() : ICONS.eye;
  }

  function eyeButton(action, shown, label) {
    return (
      '<button type="button" class="av-eye" data-action="' +
      action +
      '" aria-label="' +
      esc(label) +
      '" aria-pressed="' +
      (shown ? "true" : "false") +
      '">' +
      (shown ? eyeCrossed() : ICONS.eye) +
      "</button>"
    );
  }

  function fieldHtml(opts) {
    var id = opts.id;
    var invalid = opts.errors && opts.errors[opts.key]
      ? ' aria-invalid="true" aria-describedby="' + id + '-error"' : "";
    var controlClass = "av-control " + (opts.controlClass || "");
    return (
      '<div class="av-field">' +
      '<label class="av-label" for="' +
      id +
      '">' +
      esc(opts.label) +
      "</label>" +
      '<div class="' +
      controlClass.trim() +
      '">' +
      (opts.icon || "") +
      '<input id="' +
      id +
      '" data-state="' +
      opts.state +
      '" data-key="' +
      opts.key +
      '" type="' +
      (opts.type || "text") +
      '" value="' +
      esc(opts.value) +
      '" name="' + esc(opts.key) + '" placeholder="' +
      esc(opts.placeholder || "") +
      '" autocomplete="' +
      (opts.autocomplete || "off") +
      '" inputmode="' +
      (opts.inputmode || "text") +
      '" maxlength="' +
      (opts.maxlength || "120") +
      '" dir="' +
      (opts.dir || (opts.key === "email" || opts.key === "phone" ? "ltr" : "rtl")) +
      '"' +
      (opts.inputClass ? ' class="' + opts.inputClass + '"' : "") +
      invalid +
      " />" +
      (opts.trailing || "") +
      "</div>" +
      fieldErrorHtml(opts.errors, opts.key, id) +
      (opts.hint ? '<p class="av-field-hint">' + esc(opts.hint) + "</p>" : "") +
      "</div>"
    );
  }

  function switchLoginHtml() {
    return (
      '<p class="av-switch">قبلاً حساب ساختی؟ ' +
      '<button type="button" data-action="to-login">وارد شو</button></p>'
    );
  }
  function switchSignupHtml() {
    return (
      '<p class="av-switch">حساب نداری؟ ' +
      '<button type="button" data-action="to-signup">ثبت‌نام کن</button></p>'
    );
  }
  function termsHtml() {
    return (
      '<p class="av-terms">با ساخت حساب، ' +
      '<a href="/terms.html" target="_blank" rel="noopener">شرایط استفاده</a> و ' +
      '<a href="/privacy.html" target="_blank" rel="noopener">حریم خصوصی</a> سمپا رو می‌پذیری.</p>'
    );
  }

  function spinnerBtn(label, busyLabel, busy) {
    return (
      '<button class="av-btn av-btn-primary" type="submit"' +
      (busy ? " disabled" : "") +
      ">" +
      (busy
        ? '<span class="av-spin" aria-hidden="true"></span>' + esc(busyLabel)
        : esc(label) + '<span class="av-btn-arrow">' + ICONS.arrow + "</span>") +
      "</button>"
    );
  }

  function otpHtml(code, error) {
    var boxes = "";
    for (var i = 0; i < 6; i++) {
      boxes +=
        '<input type="text" inputmode="numeric" autocomplete="' +
        (i === 0 ? "one-time-code" : "off") +
        '" maxlength="6" value="' +
        esc((code.charAt(i) || "").trim()) +
        '" aria-label="رقم ' +
        faNum(i + 1) +
        '"' +
        (error ? ' class="invalid" aria-invalid="true" aria-describedby="av-otp-error"' : "") +
        " />";
    }
    return (
      '<div class="av-otp-region"><div class="av-otp" dir="ltr" role="group" aria-label="کد ۶ رقمی">' +
      boxes +
      "</div>" +
      (error
        ? '<p id="av-otp-error" class="av-error av-code-error" role="alert">' +
          ICONS.alert +
          "<span>" +
          esc(error) +
          "</span></p>"
        : "") + "</div>"
    );
  }

  function resendButtonHtml(resendIn, busy) {
    return (
      '<button type="button" class="av-link-btn av-resend" data-action="resend"' +
      (resendIn > 0 || busy ? " disabled" : "") +
      ">" +
      (resendIn > 0
        ? "ارسال مجدد کد (" + mmss(resendIn) + ")"
        : "ارسال مجدد کد") +
      "</button>"
    );
  }

  function signupContactHtml() {
    var s = S.signup;
    var isPhone = s.method === "phone";
    var canSwitch = isPhone
      ? true
      : features.phoneVerification !== false;
    var alternate = isPhone
      ? features.emailVerification === "unavailable"
        ? ""
        : '<div class="av-divider"><span>یا</span></div>' +
          '<button type="button" class="av-btn av-btn-outline" data-action="use-email">' +
          ICONS.mailBtn +
          "<span>ادامه با ایمیل</span></button>"
      : canSwitch
        ? '<div class="av-divider"><span>یا</span></div>' +
          '<button type="button" class="av-btn av-btn-outline" data-action="use-phone">' +
          ICONS.phone.replace('class="av-ic"', '') +
          "<span>ادامه با شماره موبایل</span></button>"
        : "";
    var field = isPhone
      ? fieldHtml({
          id: "av-signup-phone",
          label: "شماره موبایل",
          state: "signup",
          key: "phone",
          type: "tel",
          value: s.phone,
          placeholder: "0912…",
          autocomplete: "tel",
          inputmode: "numeric",
          maxlength: "20",
          icon: ICONS.phone,
          errors: s.errors,
        })
      : fieldHtml({
          id: "av-signup-email",
          label: "ایمیل",
          state: "signup",
          key: "email",
          type: "email",
          value: s.email,
          placeholder: "name@example.com",
          autocomplete: "email",
          inputmode: "email",
          maxlength: "200",
          icon: ICONS.mail,
          errors: s.errors,
        });

    return (
      progressHtml(1, 2) +
      '<h1 class="av-title av-title-gap">ساخت حساب کاربری</h1>' +
      bannerHtml(s.banner) +
      '<form class="av-form" data-form="signup-contact" novalidate>' +
      field +
      spinnerBtn(features.loaded && !isPhone && features.emailVerification === "disabled" ? "ادامه" : features.loaded ? "دریافت کد تأیید" : "در حال بررسی روش ورود…", "کمی صبر کن…", s.busy || !features.loaded) +
      "</form>" +
      (features.loaded && features.emailVerification === "unavailable" && !features.phoneVerification
        ? '<div class="av-feature-retry" role="status"><span>بررسی روش ثبت‌نام ناموفق بود.</span><button type="button" class="av-link-btn" data-action="retry-features">تلاش مجدد</button></div>' : "") +
      alternate +
      switchLoginHtml()
    );
  }

  function signupVerifyHtml() {
    var s = S.signup;
    var isPhone = s.method === "phone";
    var target = isPhone ? faDigits(normalizePhone(s.phone)) : s.email.trim();
    return (
      progressHtml(2, 2) +
      '<h1 class="av-title av-title-gap">' +
      "تأیید کد" +
      "</h1>" +
      bannerHtml(s.banner) +
      '<p class="av-verify-to">کد ارسال‌شده به <bdi dir="ltr">' + esc(target) + '</bdi></p>' +
      '<form class="av-form" data-form="signup-verify" novalidate>' +
      otpHtml(s.code, s.codeError) +
      '<div class="av-otp-meta">' +
      resendButtonHtml(s.resendIn, s.busy) +
      '<button type="button" class="av-link-btn" data-action="edit-contact">ویرایش ' +
      (isPhone ? "شماره" : "ایمیل") +
      "</button></div>" +
      spinnerBtn("تأیید کد", "در حال بررسی…", s.busy) +
      "</form>" +
      switchLoginHtml()
    );
  }

  function signupDetailsHtml() {
    var s = S.signup;
    var isPhone = s.method === "phone";
    var target = isPhone ? faDigits(normalizePhone(s.phone)) : s.email.trim();
    return (
      progressHtml(2, 2) +
      '<h1 class="av-title av-title-gap">حسابت رو کامل کن</h1>' +
      bannerHtml(s.banner) +
      '<form class="av-form" data-form="signup-details" novalidate>' +
      '<div class="av-verified' + ((isPhone ? s.phoneProof : s.emailProof) ? "" : " av-contact-only") + '"><span>' +
      ((isPhone ? s.phoneProof : s.emailProof) ? ICONS.check : iconNameForMethod(s.method)) +
      "<span>" +
      (isPhone ? "شماره موبایل" : "ایمیل") +
      ((isPhone ? s.phoneProof : s.emailProof) ? ' تأیید شد: <bdi dir="ltr">' : ': <bdi dir="ltr">') +
      esc(target) +
      "</bdi></span></span>" +
      '<button type="button" class="av-link-btn" data-action="edit-contact">ویرایش</button>' +
      "</div>" +
      (features.deferName ? "" : fieldHtml({
        id: "av-signup-name",
        label: "نام و نام خانوادگی",
        state: "signup",
        key: "name",
        value: s.name,
        placeholder: "مثلاً سارا محمدی",
        autocomplete: "name",
        maxlength: "80",
        dir: "rtl",
        icon: ICONS.user,
        errors: s.errors,
      })) +
      fieldHtml({
        id: "av-signup-password",
        label: "رمز عبور",
        state: "signup",
        key: "password",
        type: s.showPw ? "text" : "password",
        value: s.password,
        placeholder: "حداقل ۸ کاراکتر",
        autocomplete: "new-password",
        maxlength: "128",
        dir: "rtl",
        icon: ICONS.lock,
        inputClass: "has-eye",
        trailing: eyeButton(
          "toggle-signup-pw",
          s.showPw,
          s.showPw ? "پنهان کردن رمز" : "نمایش رمز"
        ),
        errors: s.errors,
      }) +
      fieldHtml({
        id: "av-signup-confirm",
        label: "تکرار رمز عبور",
        state: "signup",
        key: "confirm",
        type: s.showConfirm ? "text" : "password",
        value: s.confirm,
        placeholder: "تکرار رمز عبور",
        autocomplete: "new-password",
        maxlength: "128",
        dir: "rtl",
        icon: ICONS.lock,
        inputClass: "has-eye",
        trailing: eyeButton(
          "toggle-signup-confirm",
          s.showConfirm,
          s.showConfirm ? "پنهان کردن تکرار رمز" : "نمایش تکرار رمز"
        ),
        errors: s.errors,
      }) +
      termsHtml() +
      spinnerBtn("ساخت حساب", "در حال ساخت حساب…", s.busy) +
      "</form>" +
      switchLoginHtml()
    );
  }

  function loginHtml() {
    var l = S.login;
    return (
      '<h1 class="av-title av-title-gap">خوش برگشتی!</h1>' +
      bannerHtml(l.banner) +
      '<form class="av-form" data-form="login" novalidate>' +
      fieldHtml({
        id: "av-login-email",
        label: "ایمیل یا شماره موبایل",
        state: "login",
        key: "email",
        type: "text",
        value: l.email,
        placeholder: "a@example.com / 0912…",
        autocomplete: "username",
        maxlength: "200",
        dir: "ltr",
        icon: ICONS.user,
        errors: l.errors,
      }) +
      fieldHtml({
        id: "av-login-password",
        label: "رمز عبور",
        state: "login",
        key: "password",
        type: l.showPw ? "text" : "password",
        value: l.password,
        placeholder: "رمز عبور",
        autocomplete: "current-password",
        maxlength: "128",
        dir: "rtl",
        icon: ICONS.lock,
        inputClass: "has-eye",
        trailing: eyeButton(
          "toggle-login-pw",
          l.showPw,
          l.showPw ? "پنهان کردن رمز" : "نمایش رمز"
        ),
        errors: l.errors,
      }) +
      '<div class="av-forgot"><button type="button" class="av-link-btn" data-action="forgot">رمزت رو فراموش کردی؟</button></div>' +
      spinnerBtn("وارد شو", "در حال ورود…", l.busy) +
      "</form>" +
      switchSignupHtml()
    );
  }

  function resetHtml() {
    var r = S.reset;
    var stage = r.stage;
    var stepNum = stage === "email" ? 1 : stage === "code" ? 2 : 3;
    var title =
      stage === "email"
        ? "بازیابی رمز عبور"
        : stage === "code"
          ? "کد بازیابی رو وارد کن"
          : "رمز تازه انتخاب کن";
    var sub = stage === "code" ? "در صورت امکان بازیابی، کد ارسال می‌شود." : "";
    var body = "";
    if (stage === "email") {
      body =
        '<form class="av-form" data-form="reset-email" novalidate>' +
        fieldHtml({
          id: "av-reset-email",
          label: "ایمیل یا شماره موبایل",
          state: "reset",
          key: "email",
          type: "text",
          value: r.email,
          placeholder: "a@example.com / 0912…",
          autocomplete: "username",
          maxlength: "200",
          dir: "ltr",
          icon: ICONS.user,
          errors: r.errors,
        }) +
        spinnerBtn("ارسال کد بازیابی", "کمی صبر کن…", r.busy) +
        "</form>" +
        '<p class="av-switch">' +
        '<button type="button" data-action="to-login">بازگشت به ورود</button></p>';
    } else if (stage === "code") {
      body =
        '<form class="av-form" data-form="reset-code" novalidate>' +
        '<p class="av-verify-to"><bdi dir="ltr">' + esc(r.email.trim()) + '</bdi></p>' +
        otpHtml(r.code, r.codeError) +
        '<div class="av-otp-meta">' +
        resendButtonHtml(r.resendIn, r.busy) +
        '<button type="button" class="av-link-btn" data-action="reset-edit-email">ویرایش</button></div>' +
        spinnerBtn("ادامه", "در حال بررسی…", r.busy) +
        "</form>" +
        '<p class="av-switch">' +
        '<button type="button" data-action="to-login">بازگشت به ورود</button></p>';
    } else {
      body =
        '<form class="av-form" data-form="reset-password" novalidate>' +
        fieldHtml({
          id: "av-reset-password",
          label: "رمز عبور جدید",
          state: "reset",
          key: "password",
          type: r.showPw ? "text" : "password",
          value: r.password,
          placeholder: "حداقل ۸ کاراکتر",
          autocomplete: "new-password",
          maxlength: "128",
          dir: "rtl",
          icon: ICONS.lock,
          inputClass: "has-eye",
          trailing: eyeButton(
            "toggle-reset-pw",
            r.showPw,
            r.showPw ? "پنهان کردن رمز" : "نمایش رمز"
          ),
          errors: r.errors,
        }) +
        fieldHtml({
          id: "av-reset-confirm",
          label: "تکرار رمز عبور",
          state: "reset",
          key: "confirm",
          type: r.showConfirm ? "text" : "password",
          value: r.confirm,
          placeholder: "تکرار همان رمز",
          autocomplete: "new-password",
          maxlength: "128",
          dir: "rtl",
          icon: ICONS.lock,
          inputClass: "has-eye",
          trailing: eyeButton(
            "toggle-reset-confirm",
            r.showConfirm,
            r.showConfirm ? "پنهان کردن تکرار رمز" : "نمایش تکرار رمز"
          ),
          errors: r.errors,
        }) +
        '<button type="button" class="av-link-btn av-reset-edit" data-action="reset-edit-code">ویرایش کد بازیابی</button>' +
        spinnerBtn("ثبت رمز جدید", "در حال تغییر رمز…", r.busy) +
        "</form>" +
        '<p class="av-switch">' +
        '<button type="button" data-action="to-login">بازگشت به ورود</button></p>';
    }
    return (
      progressHtml(stepNum, 3) +
      '<h1 class="av-title' +
      (sub ? "" : " av-title-gap") +
      '">' +
      title +
      "</h1>" +
      (sub ? '<p class="av-sub">' + sub + "</p>" : "") +
      bannerHtml(r.banner) +
      body
    );
  }

  function paneHtml() {
    if (S.route === "login") return loginHtml();
    if (S.route === "reset") return resetHtml();
    var s = S.signup;
    if (s.stage === "verify") return signupVerifyHtml();
    if (s.stage === "details") return signupDetailsHtml();
    return signupContactHtml();
  }

  function currentResendScope() {
    if (S.route === "signup" && S.signup.stage === "verify")
      return S.signup;
    if (S.route === "reset" && S.reset.stage === "code") return S.reset;
    return null;
  }

  function syncResendTimer() {
    if (resendTimer) {
      clearInterval(resendTimer);
      resendTimer = null;
    }
    var scope = currentResendScope();
    if (!scope || scope.resendIn <= 0) return;
    resendTimer = setInterval(function () {
      if (!active || currentResendScope() !== scope) {
        clearInterval(resendTimer);
        resendTimer = null;
        return;
      }
      scope.resendIn = Math.max(0, scope.resendIn - 1);
      var btn = pane && pane.querySelector(".av-resend");
      if (!btn) return;
      if (scope.resendIn > 0) {
        btn.disabled = true;
        btn.textContent = "ارسال مجدد کد (" + mmss(scope.resendIn) + ")";
      } else {
        btn.disabled = false;
        btn.textContent = "ارسال مجدد کد";
        clearInterval(resendTimer);
        resendTimer = null;
      }
    }, 1000);
  }

  function bindOtp(rootEl, scope, onComplete) {
    var inputs = Array.prototype.slice.call(
      rootEl.querySelectorAll(".av-otp input")
    );
    if (!inputs.length) return;
    function sync() {
      scope.code = inputs.map(function (inp) {
        return onlyDigits(inp.value).charAt(0) || " ";
      }).join("").trimEnd();
      scope.codeError = "";
      inputs.forEach(function (x) {
        x.classList.remove("invalid");
        x.removeAttribute("aria-invalid");
        x.removeAttribute("aria-describedby");
      });
      var err = rootEl.querySelector(".av-code-error");
      if (err) err.remove();
    }
    function complete() {
      if (/^\d{6}$/.test(scope.code) && onComplete) onComplete();
    }
    function fill(raw, idx) {
      if (scope.busy) return;
      raw = onlyDigits(raw);
      if (!raw) return;
      var start = raw.length >= 6 ? 0 : idx;
      if (raw.length >= 6) inputs.forEach(function (inp) { inp.value = ""; });
      raw.slice(0, 6-start).split("").forEach(function(d,k) { inputs[start+k].value=d; });
      sync();
      inputs[Math.min(start + raw.length, 5)].focus({preventScroll:true});
      complete();
    }
    inputs.forEach(function (inp, idx) {
      inp.addEventListener("paste", function(e) {
        e.preventDefault();
        fill(e.clipboardData.getData("text"), idx);
      });
      inp.addEventListener("input", function () {
        if (scope.busy) return;
        var raw = onlyDigits(inp.value);
        if (raw.length > 1) { fill(raw, idx); return; }
        inp.value = raw;
        sync();
        if (raw && idx < 5) inputs[idx + 1].focus({preventScroll:true});
        complete();
      });
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !inp.value && idx > 0) {
          inputs[idx - 1].value = "";
          inputs[idx - 1].focus({preventScroll:true});
          sync();
          e.preventDefault();
        } else if (e.key === "ArrowRight" && idx < 5) {
          inputs[idx + 1].focus({preventScroll:true});
          e.preventDefault();
        } else if (e.key === "ArrowLeft" && idx > 0) {
          inputs[idx - 1].focus({preventScroll:true});
          e.preventDefault();
        }
      });
      inp.addEventListener("focus", function () { inp.select(); });
    });
  }

  function fitCard() {
    if (!shell || !active) return;
    var card = shell.querySelector(".av-card");
    if (!card) return;
    // Allow the shell to scroll instead of shrinking the user's text and touch targets.
    card.style.zoom = "1";
  }

  function render(opts) {
    if (!shell || !active || closeIntro) return;
    opts = opts || {};
    var scrollPane = pane.parentNode;
    var oldForm = pane.querySelector("form");
    var oldKind = oldForm && oldForm.getAttribute("data-form");
    var oldScroll = scrollPane ? scrollPane.scrollTop : 0;
    var prior = document.activeElement;
    var priorId = prior && pane.contains(prior) && prior.id ? prior.id : "";
    var caretStart = null, caretEnd = null;
    if (priorId && prior instanceof HTMLInputElement) {
      try { caretStart = prior.selectionStart; caretEnd = prior.selectionEnd; } catch (_) {}
    }
    pane.innerHTML = paneHtml();
    var detailsStage = S.route === "signup" && S.signup.stage === "details";
    var footerLegal = shell.querySelector(".av-foot-legal");
    if (footerLegal) footerLegal.hidden = detailsStage;
    if (pane.parentNode) {
      pane.parentNode.classList.toggle("av-details-pane", detailsStage);
      pane.parentNode.classList.toggle("av-reset-pane", S.route === "reset");
    }
    var form = pane.querySelector("form");
    var sameView = !!form && oldKind === form.getAttribute("data-form");
    if (scrollPane) scrollPane.scrollTop = opts.scrollTop || !sameView ? 0 : oldScroll;
    var scope = S[S.route];
    if (form) form.setAttribute("aria-busy", scope.busy ? "true" : "false");
    if (scope.busy) pane.querySelectorAll("input, button").forEach(function(control) {
      control.disabled = true;
    });
    if (S.route === "signup" && S.signup.stage === "verify") {
      var s = S.signup;
      bindOtp(pane, s, function () {
        if (verifyAutoTimer) clearTimeout(verifyAutoTimer);
        verifyAutoTimer = setTimeout(function () {
          if (
            active &&
            S.route === "signup" &&
            S.signup.stage === "verify" &&
            /^\d{6}$/.test(S.signup.code) &&
            !S.signup.busy
          ) {
            confirmSignupCode();
          }
        }, 140);
      });
    } else if (S.route === "reset" && S.reset.stage === "code") {
      bindOtp(pane, S.reset, null);
    }
    var target = opts.otpFocus ? pane.querySelector(".av-otp input")
      : opts.focus ? pane.querySelector(opts.focus)
      : opts.focusForm === true ? form && form.querySelector("input:not([type=hidden])")
      : sameView && priorId ? document.getElementById(priorId) : null;
    if (target && !target.disabled) {
      target.focus({preventScroll:true});
      if (!opts.otpFocus && !opts.focus && !opts.focusForm && caretStart !== null) {
        try {target.setSelectionRange(caretStart,caretEnd);} catch (_) {}
      }
      // Only reveal an actually hidden field, not a field already in the viewport.
      if (scrollPane && (opts.focus || opts.otpFocus || opts.focusForm)) {
        var fieldRect = target.getBoundingClientRect(), paneRect = scrollPane.getBoundingClientRect();
        if (fieldRect.top < paneRect.top || fieldRect.bottom > paneRect.bottom)
          target.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
      }
    }
    syncResendTimer();
    if (opts.scrollTop) shell.scrollTop = 0;
    fitCard();
  }

  function updateThemeButton() {
    if (!shell) return;
    var dark = document.documentElement.classList.contains("dark");
    var btn = shell.querySelector(".av-theme");
    if (!btn) return;
    btn.innerHTML = dark ? ICONS.sun : ICONS.moon;
    btn.setAttribute("aria-label", dark ? "پوستهٔ روشن" : "پوستهٔ تیره");
    btn.title = dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره";
  }

  function buildShell() {
    shell = document.createElement("div");
    shell.className = "av-shell";
    shell.setAttribute("dir", "rtl");
    shell.innerHTML =
      '<div class="av-bg" aria-hidden="true"><span></span><span></span><span></span></div>' +
      '<header class="av-top">' +
      '<a class="av-brand" href="/" data-action="home" aria-label="سمپا مشاوره">' +
      BRAND_SVG +
      "</a>" +
      '<div class="av-top-actions">' +
      '<button type="button" class="av-theme" data-action="theme" aria-label="پوستهٔ تیره" title="تغییر به حالت تیره"></button>' +
      '<button type="button" class="av-home" data-action="home"><span>صفحه اصلی</span>' +
      ICONS.arrow +
      "</button>" +
      "</div></header>" +
      '<main class="av-main"><div class="av-card">' +
      '<aside class="av-aside" aria-label="سمپا مشاوره">' +
      '<span class="av-pixels" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<div class="av-arch"><img src="/mentor.webp" alt="" draggable="false" /></div>' +
      '<div class="av-aside-copy">' +
      '<span class="av-aside-dash" aria-hidden="true"></span>' +
      "<h2>درست و <em>اصولی</em> درس بخون.</h2>" +
      "</div></aside>" +
      '<section class="av-pane"><div class="av-wrap"></div></section>' +
      "</div></main>" +
      '<footer class="av-foot">' +
      '<a href="/about.html">پشتیبانی</a><span class="av-foot-legal"><i aria-hidden="true">·</i><a href="/privacy.html" target="_blank" rel="noopener">حریم خصوصی</a><i aria-hidden="true">·</i><a href="/terms.html" target="_blank" rel="noopener">قوانین</a></span></footer>';
    document.body.appendChild(shell);
    pane = shell.querySelector(".av-wrap");
    updateThemeButton();

    shell.addEventListener("click", onClick);
    shell.addEventListener("input", onInput);
    shell.addEventListener("submit", onSubmit);
  }

  function clearFieldError(input) {
    if (!input) return;
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
    var field = input.closest(".av-field");
    if (!field) return;
    var err = field.querySelector(".av-error");
    if (err) err.remove();
  }

  function onInput(e) {
    var input = e.target;
    if (!input || !input.getAttribute) return;
    var scopeName = input.getAttribute("data-state");
    var key = input.getAttribute("data-key");
    if (!scopeName || !key) return;
    var scope = S[scopeName];
    if (!scope) return;
    scope[key] = input.value;
    if (scopeName === "signup" && (key === "email" || key === "phone")) scope.methodInteracted = true;
    if (scope.errors && scope.errors[key]) {
      delete scope.errors[key];
      clearFieldError(input);
    }
    if (scope.banner && scope.banner.tone === "error") {
      scope.banner = null;
      var banner = pane.querySelector(".av-banner:not(.ok)");
      if (banner) banner.remove();
    }
    input.removeAttribute("aria-invalid");
  }

  function onClick(e) {
    var target = e.target && e.target.closest ? e.target.closest("[data-action]") : null;
    if (!target) return;
    var action = target.getAttribute("data-action");
    if (action === "theme") {
      var dark = document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", !dark);
      try {
        localStorage.setItem("consult.theme", !dark ? "dark" : "light");
      } catch (err) {}
      window.dispatchEvent(new Event("sampa-preference-change"));
      updateThemeButton();
      return;
    }
    if (action === "home") {
      e.preventDefault();
      deactivate(true);
      return;
    }
    if (action === "to-login") {
      e.preventDefault();
      S.login = newLogin();
      S.reset = newReset();
      S.route = "login";
      route = "login";
      switchMode("login");
      render({ scrollTop: true });
      return;
    }
    if (action === "to-signup") {
      e.preventDefault();
      S.signup = newSignup();
      S.login = newLogin();
      S.reset = newReset();
      S.route = "signup";
      route = "signup";
      switchMode("signup");
      render({ scrollTop: true });
      return;
    }
    if (action === "forgot") {
      e.preventDefault();
      S.reset = newReset();
      if (S.login.email) S.reset.email = S.login.email.trim();
      S.route = "reset";
      render({ scrollTop: true });
      return;
    }
    if (action === "retry-features") {
      e.preventDefault();
      loadFeatures();
      return;
    }
    if (action === "use-email") {
      e.preventDefault();
      var sig = S.signup;
      sig.method = "email";
      sig.methodInteracted = true;
      sig.stage = "contact";
      sig.code = "";
      sig.codeError = "";
      sig.emailProof = "";
      sig.phoneProof = "";
      sig.resendIn = 0;
      sig.banner = null;
      sig.errors = {};
      render({ focus: "#av-signup-email" });
      return;
    }
    if (action === "use-phone") {
      e.preventDefault();
      var sigp = S.signup;
      sigp.method = "phone";
      sigp.methodInteracted = true;
      sigp.stage = "contact";
      sigp.code = "";
      sigp.codeError = "";
      sigp.emailProof = "";
      sigp.phoneProof = "";
      sigp.resendIn = 0;
      sigp.banner = null;
      sigp.errors = {};
      render({ focus: "#av-signup-phone" });
      return;
    }
    if (action === "edit-contact") {
      e.preventDefault();
      var cs = S.signup;
      cs.stage = "contact";
      cs.code = "";
      cs.codeError = "";
      cs.phoneProof = "";
      cs.emailProof = "";
      cs.resendIn = 0;
      cs.banner = null;
      cs.errors = {};
      render({
        focus: cs.method === "phone" ? "#av-signup-phone" : "#av-signup-email",
      });
      return;
    }
    if (action === "reset-edit-code") {
      e.preventDefault();
      S.reset.stage = "code";
      S.reset.password = "";
      S.reset.confirm = "";
      S.reset.showPw = false;
      S.reset.showConfirm = false;
      S.reset.errors = {};
      S.reset.banner = null;
      render({ otpFocus: true, scrollTop: true });
      return;
    }
    if (action === "reset-edit-email") {
      e.preventDefault();
      var rs = S.reset;
      rs.stage = "email";
      rs.code = "";
      rs.password = "";
      rs.confirm = "";
      rs.showPw = false;
      rs.showConfirm = false;
      rs.codeError = "";
      rs.resendIn = 0;
      rs.banner = null;
      rs.errors = {};
      render({ focus: "#av-reset-email" });
      return;
    }
    if (action === "resend") {
      e.preventDefault();
      if (S.route === "signup" && S.signup.stage === "verify") {
        sendSignupCode(false);
      } else if (S.route === "reset" && S.reset.stage === "code") {
        sendResetCode(false);
      }
      return;
    }
    if (action === "toggle-login-pw") {
      togglePassword(S.login, "showPw", "av-login-password", target);
      return;
    }
    if (action === "toggle-signup-pw") {
      togglePassword(S.signup, "showPw", "av-signup-password", target);
      return;
    }
    if (action === "toggle-signup-confirm") {
      togglePassword(S.signup, "showConfirm", "av-signup-confirm", target);
      return;
    }
    if (action === "toggle-reset-pw") {
      togglePassword(S.reset, "showPw", "av-reset-password", target);
      return;
    }
    if (action === "toggle-reset-confirm") {
      togglePassword(S.reset, "showConfirm", "av-reset-confirm", target);
      return;
    }
  }

  function onSubmit(e) {
    var form = e.target;
    if (!form || !form.getAttribute) return;
    var kind = form.getAttribute("data-form");
    if (!kind) return;
    e.preventDefault();
    if (kind === "signup-contact") submitSignupContact();
    else if (kind === "signup-verify") confirmSignupCode();
    else if (kind === "signup-details") submitSignupDetails();
    else if (kind === "login") submitLogin();
    else if (kind === "reset-email") sendResetCode(true);
    else if (kind === "reset-code") submitResetCode();
    else if (kind === "reset-password") submitResetPassword();
  }

  function focusFirstError(scopeName, order) {
    var scope = S[scopeName];
    for (var i = 0; i < order.length; i++) {
      if (scope.errors && scope.errors[order[i]]) {
        render({ focus: "#av-" + scopeName + "-" + order[i] });
        return;
      }
    }
    render();
  }

  function submitSignupContact() {
    var s = S.signup;
    if (s.busy || !features.loaded) return;
    s.banner = null;
    var errs = {};
    if (s.method === "phone") {
      var cleanPhone = normalizePhone(s.phone);
      if (!cleanPhone) errs.phone = "شماره موبایل رو وارد کن.";
      else if (!PHONE_RE.test(cleanPhone))
        errs.phone = "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.";
      if (features.phoneVerification === false)
        s.banner = { tone: "error", text: "ثبت‌نام با شماره موبایل در دسترس نیست." };
    } else {
      if (!s.email.trim()) errs.email = "ایمیل رو وارد کن.";
      else if (!EMAIL_RE.test(s.email.trim()))
        errs.email = "ایمیل واردشده معتبر نیست.";
    }
    s.errors = errs;
    if (Object.keys(errs).length) {
      focusFirstError("signup", ["phone", "email"]);
      return;
    }
    if (s.banner && s.banner.tone === "error") {
      render();
      return;
    }
    sendSignupCode(true);
  }

  function sendSignupCode(first) {
    var s = S.signup;
    if (s.busy) return;
    s.busy = true;
    s.banner = null;
    s.codeError = "";
    render();
    var p;
    if (s.method === "phone") {
      if (features.phoneVerification === false) {
        s.busy = false;
        s.banner = { tone: "error", text: "ثبت‌نام با شماره موبایل در دسترس نیست." };
        render();
        return;
      }
      p = api("auth/phone/start", { phone: normalizePhone(s.phone) });
    } else {
      if (features.emailVerification === "unavailable") {
        s.busy = false;
        s.banner = { tone: "error", text: "سرویس ثبت‌نام در دسترس نیست. کمی بعد دوباره تلاش کن." };
        render();
        return;
      }
      p = api("auth/email/start", { email: s.email.trim() });
    }
    p.then(function () {
      s.busy = false;
      s.code = "";
      s.resendIn = RESEND_SECONDS;
      if (first) {
        if (features.emailVerification === "disabled" && s.method === "email") {
          s.stage = "details";
          render({ focus: features.deferName ? "#av-signup-password" : "#av-signup-name", scrollTop: true });
        } else {
          s.stage = "verify";
          render({ otpFocus: true, scrollTop: true });
        }
      } else {
        s.banner = {
          tone: "ok",
          text:
            s.method === "phone"
              ? "کد تازه به شماره موبایلت پیامک شد."
              : "کد تازه به ایمیلت فرستاده شد.",
        };
        render({ otpFocus: true });
      }
    }).catch(function (err) {
      s.busy = false;
      if (first) {
        s.banner = { tone: "error", text: err.message };
        render();
      } else {
        s.codeError = err.message;
        render({ otpFocus: true });
      }
    });
  }

  function confirmSignupCode() {
    var s = S.signup;
    if (s.busy) return;
    var clean = onlyDigits(s.code);
    if (!/^\d{6}$/.test(s.code)) {
      s.codeError = "کد تأیید ۶ رقم است.";
      render({ otpFocus: true });
      return;
    }
    s.busy = true;
    s.codeError = "";
    s.banner = null;
    render();
    var req =
      s.method === "phone"
        ? api("auth/phone/confirm", {
            phone: normalizePhone(s.phone),
            code: clean,
          }).then(function (res) {
            s.phoneProof = res.phoneProof || "";
          })
        : api("auth/email/confirm", {
            email: s.email.trim(),
            code: clean,
          }).then(function (res) {
            s.emailProof = res.emailProof || "";
          });
    req.then(function () {
      s.busy = false;
      s.code = "";
      s.stage = "details";
      render({ focus: features.deferName ? "#av-signup-password" : "#av-signup-name", scrollTop: true });
    }).catch(function (err) {
      s.busy = false;
      s.code = "";
      s.codeError = err.message;
      render({ otpFocus: true });
    });
  }

  function submitSignupDetails() {
    var s = S.signup;
    if (s.busy) return;
    var errs = {};
    if (!features.deferName && s.name.trim().length < 2) errs.name = "نام باید حداقل ۲ حرف باشد.";
    if (s.password.length < PASSWORD_MIN)
      errs.password = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
    if (s.confirm !== s.password)
      errs.confirm = "تکرار رمز عبور با رمز عبور یکسان نیست.";
    s.errors = errs;
    if (Object.keys(errs).length) {
      focusFirstError("signup", ["name", "password", "confirm"]);
      return;
    }
    if (s.method === "phone" && !s.phoneProof) {
      s.stage = "verify";
      s.banner = { tone: "error", text: "شماره موبایلت هنوز تأیید نشده. دوباره کد رو بگیر." };
      render({ otpFocus: true });
      return;
    }
    if (s.method === "email" && features.emailVerification !== "disabled" && !s.emailProof) {
      s.stage = "verify";
      s.banner = { tone: "error", text: "ایمیلت هنوز تأیید نشده. دوباره کد رو بگیر." };
      render({ otpFocus: true });
      return;
    }
    s.busy = true;
    s.banner = null;
    render();
    var payload = {
      password: s.password,
      acceptTerms: true,
      marketingOptIn: false,
    };
    if(features.deferName) payload.deferName=true;
    else payload.name=s.name.trim();
    if (s.method === "phone") {
      payload.phone = normalizePhone(s.phone);
      payload.phoneProof = s.phoneProof;
    } else {
      payload.email = s.email.trim();
      if (features.emailVerification !== "disabled") payload.emailProof = s.emailProof;
    }
    api("auth/register", payload)
      .then(function (data) {
        sessionStorage.setItem(TOKEN_KEY, data.token);
        openPanel();
      })
      .catch(function (err) {
        s.busy = false;
        s.banner = { tone: "error", text: err.message };
        render();
      });
  }

  function submitLogin() {
    var l = S.login;
    if (l.busy) return;
    var errs = {};
    var loginPhone = normalizePhone(l.email);
    var loginIsPhone = l.email.indexOf("@") === -1 && PHONE_RE.test(loginPhone);
    if (!l.email.trim()) errs.email = "ایمیل یا شماره موبایل رو وارد کن.";
    else if (!loginIsPhone && !EMAIL_RE.test(l.email.trim()))
      errs.email = "ایمیل یا شماره موبایل معتبر نیست.";
    if (!l.password) errs.password = "رمز عبور رو وارد کن.";
    l.errors = errs;
    if (Object.keys(errs).length) {
      focusFirstError("login", ["email", "password"]);
      return;
    }
    l.busy = true;
    l.banner = null;
    render();
    api("auth/login", {
      email: loginIsPhone ? loginPhone : l.email.trim(),
      password: l.password,
    })
      .then(function (data) {
        sessionStorage.setItem(TOKEN_KEY, data.token);
        openPanel();
      })
      .catch(function (err) {
        l.busy = false;
        l.banner = { tone: "error", text: err.message };
        render();
      });
  }

  function sendResetCode(first) {
    var r = S.reset;
    if (r.busy) return;
    var raw = r.email.trim();
    var phone = normalizePhone(raw);
    var isPhone = raw.indexOf("@") === -1 && PHONE_RE.test(phone);
    if (first) {
      var errs = {};
      if (!raw) errs.email = "ایمیل یا شماره موبایل رو وارد کن.";
      else if (!isPhone && !EMAIL_RE.test(raw))
        errs.email = "ایمیل یا شماره موبایل معتبر نیست.";
      else if (isPhone && features.phoneVerification === false)
        errs.email = "بازیابی پیامکی اکنون در دسترس نیست؛ از ایمیل تأییدشده یا پشتیبانی استفاده کن.";
      r.errors = errs;
      if (Object.keys(errs).length) {
        focusFirstError("reset", ["email"]);
        return;
      }
    }
    r.busy = true;
    r.banner = null;
    render();
    api(
      "auth/password/forgot",
      isPhone ? { phone: phone } : { email: raw }
    )
      .then(function () {
        r.busy = false;
        r.code = "";
        r.resendIn = RESEND_SECONDS;
        if (first) {
          r.stage = "code";
          r.codeError = "";
          render({ otpFocus: true, scrollTop: true });
        } else {
          r.banner = {
            tone: "ok",
            text: "درخواست ثبت شد. در صورت واجد شرایط بودن، کد جدید دریافت می‌کنی.",
          };
          render({ otpFocus: true });
        }
      })
      .catch(function (err) {
        r.busy = false;
        if (first) {
          r.banner = { tone: "error", text: err.message };
          render();
        } else {
          r.codeError = err.message;
          render({ otpFocus: true });
        }
      });
  }

  function submitResetCode() {
    var r = S.reset;
    if (r.busy) return;
    var clean = onlyDigits(r.code);
    if (!/^\d{6}$/.test(r.code)) {
      r.codeError = "کد بازیابی ۶ رقم است.";
      render({ otpFocus: true });
      return;
    }
    r.codeError = "";
    r.banner = null;
    r.stage = "password";
    render({ focus: "#av-reset-password", scrollTop: true });
  }

  function submitResetPassword() {
    var r = S.reset;
    if (r.busy) return;
    var errs = {};
    if (r.password.length < PASSWORD_MIN)
      errs.password = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
    if (r.confirm !== r.password)
      errs.confirm = "تکرار رمز عبور با رمز عبور یکسان نیست.";
    r.errors = errs;
    if (Object.keys(errs).length) {
      focusFirstError("reset", ["password", "confirm"]);
      return;
    }
    r.busy = true;
    r.banner = null;
    render();
    var rawTarget = r.email.trim();
    var targetPhone = normalizePhone(rawTarget);
    var targetIsPhone =
      rawTarget.indexOf("@") === -1 && PHONE_RE.test(targetPhone);
    var resetPayload = {
      code: onlyDigits(r.code),
      password: r.password,
    };
    if (targetIsPhone) resetPayload.phone = targetPhone;
    else resetPayload.email = rawTarget;
    api("auth/password/reset", resetPayload)
      .then(function () {
        var email = r.email.trim();
        var info = "رمزت با موفقیت عوض شد. حالا وارد شو.";
        S.reset = newReset();
        S.login = newLogin();
        S.login.email = email;
        S.login.banner = { tone: "ok", text: info };
        S.route = "login";
        route = "login";
        switchMode("login");
        render({ focus: "#av-login-password", scrollTop: true });
      })
      .catch(function (err) {
        r.busy = false;
        r.banner = { tone: "error", text: err.message };
        render();
      });
  }

  // All web viewport sizes share the full-bleed introduction and continue
  // through the existing login/signup routes.
  var closeIntro;
  function directAuthEntry() {
    var query = new URLSearchParams(location.search);
    var intent = authIntent();
    // An old sessionStorage introSeen flag must not skip the poster for a new
    // independent visit; only this history entry's explicit intent can do so.
    return query.has("payment") || query.has("purchase-v2") || query.has("coach") ||
      query.has("plan") || intent === "checkout" || intent === "legacy" ||
      intent === "continue" || (!entryMode() && isAuthHash(location.hash));
  }
  function showIntro() {
    if (directAuthEntry() || closeIntro) return;

    var slides = [
      ["هر روز، یه قدم ", "جلوتر.", "از برنامه تا تحلیل آزمون"],
      ["برنامه‌ای برای ", "تو.", "متناسب با زمان و هدف تو"],
      ["از اشتباهت ", "یاد بگیر.", "تحلیل آزمون و پیگیری پیشرفت"]
    ];
    var intro = document.createElement("main");
    intro.className = "av-intro";
    intro.innerHTML = '<div class="av-intro-copy"></div>' +
      '<div class="av-scene" aria-hidden="true"></div>' +
      '<div class="av-intro-art-space" aria-hidden="true"></div>' +
      '<div class="av-steps" role="group" aria-label="معرفی سمپا">' + slides.map(function (slide, i) {
        return '<button type="button" data-slide="' + i + '" aria-label="' + slide[0] + slide[1] + '"><span></span></button>';
      }).join("") + '</div>' +
      '<button type="button" data-action="to-signup">ثبت‌نام دانش‌آموز</button>' +
      '<button type="button" data-action="to-login">ورود به حساب</button>';
    shell.classList.add("av-welcome");
    shell.appendChild(intro);
    var index = 0, touch, wideScene, timer;
    var wide = matchMedia("(min-width: 760px) and (min-height: 480px)");
    var shortLandscape = matchMedia("(orientation: landscape) and (max-height: 479px) and (min-width: 540px)");
    var scene = intro.querySelector(".av-scene");
    var steps = intro.querySelectorAll("[data-slide]");
    var reduced = matchMedia("(prefers-reduced-motion: reduce)");
    var copy = intro.querySelector(".av-intro-copy");
    var artSpace = intro.querySelector(".av-intro-art-space");
    var lastFrame;
    function fitScene() {
      if (!intro.isConnected) return;
      // All artwork shares the actual poster canvas. The measured empty band
      // excludes headline, theme control, progress and both live CTAs.
      var box = scene.getBoundingClientRect();
      var safe = artSpace.getBoundingClientRect();
      var artLeft = 0;
      var artWidth = shortLandscape.matches ? safe.right - box.left : box.width;
      var top = safe.top - box.top + 6;
      var bottom = safe.bottom - box.top - 6;
      var frame = [index, box.width, box.height, top, bottom, reduced.matches,
        artLeft, artWidth, !wide.matches];
      if (!box.width || top >= bottom || frame.join() === lastFrame) return;
      lastFrame = frame.join();
      if (wideScene) {
        wideScene(scene, ...frame);
      } else {
        scene.style.setProperty("--fallback-top", top + "px");
        scene.style.setProperty("--fallback-width", artWidth + "px");
        scene.style.setProperty("--fallback-height", (bottom - top) + "px");
        scene.style.setProperty("--fallback-right", (box.width - artWidth - artLeft) + "px");
        if (scene.dataset.fallbackSlide !== String(index)) {
          scene.dataset.fallbackSlide = String(index);
          scene.innerHTML = '<img src="/intro/' + index + '-light.svg" alt=""><img src="/intro/' + index + '-dark.svg" alt="">';
        }
      }
    }
    var resize = new ResizeObserver(fitScene);
    resize.observe(scene);
    resize.observe(copy);
    resize.observe(artSpace);
    function motionPreferenceChanged() {
      fitScene();
      schedule();
    }
    reduced.addEventListener("change", motionPreferenceChanged);

    function draw() {
      fitScene();
    }
    function layout() {
      // Draw the same real motion artwork on mobile, tablet and desktop.
      // The local SVG fallback never obstructs sign-in if a module is missing.
      if (wideScene === undefined) {
        wideScene = null;
        import("/intro/wide.js").then(function (art) {
          wideScene = art.wideScene;
          lastFrame = null;
          if (intro.isConnected) draw();
        }).catch(function () {
          // A stale deployment or interrupted asset request must not block login.
        });
      }
      lastFrame = null;
      show(index);
    }
    function show(i) {
      index = (i + slides.length) % slides.length;
      var title = document.createElement("h1");
      var accent = document.createElement("em");
      var subtitle = document.createElement("p");
      accent.textContent = slides[index][1];
      title.append(slides[index][0], accent);
      subtitle.textContent = slides[index][2];
      copy.replaceChildren(title, subtitle);
      draw();
      steps.forEach(function (step, n) {
        step.setAttribute("aria-pressed", String(n === index));
        step.classList.toggle("passed", n < index);
      });
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (!document.hidden && !reduced.matches)
        timer = setTimeout(function () { show(index + 1); }, 5200);
    }
    intro.addEventListener("click", function (event) {
      var step = event.target.closest("[data-slide]");
      if (step && Number(step.dataset.slide) !== index) show(Number(step.dataset.slide));
      if (event.target.closest("[data-action]")) {
        // A CTA is an explicit choice, scoped to this history entry. Reload
        // or switching between forms must not reopen the introduction.
        markAuthIntent("continue");
        closeIntro();
      }
    });
    intro.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      show(index + (event.key === "ArrowLeft" ? 1 : -1));
      steps[index].focus();
    });
    intro.addEventListener("touchstart", function (e) { touch = e.touches[0]; }, {passive:true});
    intro.addEventListener("touchend", function (e) {
      if (!touch) return;
      var dx = e.changedTouches[0].clientX - touch.clientX;
      if (Math.abs(dx) > Math.max(40, Math.abs(e.changedTouches[0].clientY - touch.clientY)))
        show(index + Math.sign(dx));
      touch = null;
    });
    document.addEventListener("visibilitychange", schedule);
    wide.addEventListener("change", layout);
    shortLandscape.addEventListener("change", layout);
    closeIntro = function () {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      wide.removeEventListener("change", layout);
      shortLandscape.removeEventListener("change", layout);
      reduced.removeEventListener("change", motionPreferenceChanged);
      resize.disconnect();
      shell.classList.remove("av-welcome");
      intro.remove();
      closeIntro = null;
    };
    layout();
  }

  function activate(routeName, opts) {
    if (!shell) buildShell();
    if (sessionStorage.getItem(TOKEN_KEY)) return;
    active = true;
    document.documentElement.classList.add("av-active");
    shell.style.display = "flex";
    if (!S.route || S.route !== routeName || opts === "reset") {
      S.route = routeName;
      if (routeName === "signup") S.signup = S.signup || newSignup();
      if (routeName === "login") S.login = S.login || newLogin();
    }
    S.route = routeName;
    route = routeName;
    lastHash = authHash();
    document.title =
      routeName === "login" ? "ورود | سمپا مشاوره" : "ثبت‌نام | سمپا مشاوره";
    if (directAuthEntry()) {
      if (closeIntro) closeIntro();
    } else {
      showIntro();
    }
    render({ scrollTop: true });
    if (S.route === "signup" && S.signup.stage === "verify") {
      var first = shell.querySelector(".av-otp input");
      if (first) first.focus();
    }
  }

  function deactivate(goHome) {
    if (!active) return;
    if (closeIntro) closeIntro();
    active = false;
    if (resendTimer) {
      clearInterval(resendTimer);
      resendTimer = null;
    }
    if (verifyAutoTimer) clearTimeout(verifyAutoTimer);
    document.documentElement.classList.remove("av-active");
    if (shell) shell.style.display = "none";
    document.title = appTitle || "مشاوره و برنامه‌ریزی کنکور | سمپا مشاوره";
    if (goHome) {
      if (entryMode()) { location.assign("/"); return; }
      var base = location.pathname + location.search;
      history.pushState(null, "", base);
      window.dispatchEvent(new PopStateEvent("popstate"));
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  }

  function checkRoute() {
    var hash = authHash();
    if (entryMode() && sessionStorage.getItem(TOKEN_KEY)) {
      openPanel();
      return;
    }
    if (hash === lastHash && (active || !isAuthHash(hash))) return;
    lastHash = hash;
    if (!isAuthHash(hash)) {
      if (active) deactivate(false);
      return;
    }
    if (sessionStorage.getItem(TOKEN_KEY)) {
      history.replaceState(null, "", location.pathname + location.search);
      return;
    }
    var nextRoute = routeFromHash(hash);
    if (!active) {
      S.route = nextRoute;
      if (nextRoute === "signup") S.signup = newSignup();
      if (nextRoute === "login") S.login = newLogin();
      activate(nextRoute);
    } else if (route !== nextRoute) {
      if (nextRoute === "signup") S.signup = newSignup();
      if (nextRoute === "login") S.login = newLogin();
      S.reset = newReset();
      activate(nextRoute);
    }
  }

  function loadFeatures() {
    features.loaded = false;
    if (active && S.route === "signup" && S.signup.stage === "contact") render();
    api("auth/features")
      .then(function (f) {
        features.deferName = f.consultDeferredName === true;
        features.emailVerification = f.emailVerification ? "required" : features.deferName ? "unavailable" : "disabled";
        features.phoneVerification = f.phoneVerification === true;
        features.loaded = true;
        if (active && S.route === "signup" && S.signup.stage === "contact") {
          var s = S.signup;
          if (features.phoneVerification && !s.methodInteracted && !s.email.trim() && !s.phone.trim())
            s.method = "phone";
          render();
        }
      })
      .catch(function () {
        features.emailVerification = "unavailable";
        features.deferName = false;
        features.phoneVerification = false;
        features.loaded = true;
        if (active && S.route === "signup" && S.signup.stage === "contact") render();
      });
  }

  /* React Landing calls history.pushState directly; catch it immediately. */
  ["pushState", "replaceState"].forEach(function (method) {
    var original = history[method];
    if (typeof original !== "function") return;
    history[method] = function () {
      var result = original.apply(history, arguments);
      try {
        checkRoute();
      } catch (err) {}
      return result;
    };
  });

  window.addEventListener("hashchange", checkRoute);
  window.addEventListener("popstate", checkRoute);
  window.addEventListener("resize", fitCard);
  // Keep the auth overlay, React panel and other tabs on one saved preference.
  function syncAuthTheme() {
    try {
      var pref = localStorage.getItem("consult.theme");
      var native;
      try { native = sessionStorage.getItem("sampa.native.system-dark"); } catch (ignored) {}
      var systemDark = native === "true" || native === "false" ? native === "true" : matchMedia("(prefers-color-scheme: dark)").matches;
      var dark = pref === "dark" || (pref === "system" && systemDark);
      document.documentElement.classList.toggle("dark", dark);
    } catch (err) {}
    updateThemeButton();
  }
  window.addEventListener("storage", function(e) { if (e.key === "consult.theme" || e.key === null) syncAuthTheme(); });
  window.addEventListener("sampa-preference-change", syncAuthTheme);
  window.addEventListener("sampa-native-system-theme", syncAuthTheme);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncAuthTheme);
  setInterval(checkRoute, 150);

  function boot() {
    appTitle = document.title || appTitle;
    if (entryMode() && sessionStorage.getItem(TOKEN_KEY)) {
      openPanel();
      return;
    }
    if (sessionStorage.getItem(TOKEN_KEY)) {
      if (isAuthHash(location.hash)) {
        history.replaceState(null, "", location.pathname + location.search);
      }
      return;
    }
    loadFeatures();
    lastHash = authHash();
    checkRoute();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  // Keep our CSS/JS out of stale service-worker caches on route changes.
  window.addEventListener("load", function () {
    if (isAuthHash(authHash()) && !sessionStorage.getItem(TOKEN_KEY)) {
      loadFeatures();
      checkRoute();
    }
    fitCard();
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(fitCard).catch(function () {});
  }
})();
