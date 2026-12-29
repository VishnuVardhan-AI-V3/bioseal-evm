import type { SupportedLocale } from '../types';

export const KIOSK_TEXT: Record<
  SupportedLocale,
  {
    step1Label: string;
    step2Label: string;
    step3Label: string;
    heading: string;
    subheading: string;
    selectInstruction: string;
    selectedBadge: string;
    continueToConfirm: string;
    changeChoice: string;
    confirmHeading: string;
    confirmBody: string;
    privacyNotice: string;
    placeFinger: string;
    scanning: string;
    encryptingLocally: string;
    submitVote: string;
    altTokenTab: string;
    biometricTab: string;
    altTokenPrompt: string;
    altTokenPlaceholder: string;
    confirmedTitle: string;
    confirmedSubtitle: string;
    receiptLabel: string;
    matchTimeLabel: string;
    secrecyReminder: string;
    nextVoterButton: string;
    networkPausedTitle: string;
    networkPausedBody: string;
    pollingClosedTitle: string;
    pollingClosedBody: string;
    deviceFailedTitle: string;
    deviceFailedBody: string;
    repeatCycleInstruction: string;
    autoResetLabel: string;
    votersRemainingLabel: string;
    cycleStoppedClosed: string;
  }
> = {
  en: {
    step1Label: '01. Select Party',
    step2Label: '02. Biometric Confirmation',
    step3Label: '03. Vote Confirmed',
    heading: 'Electronic Voting Terminal',
    subheading: 'Choose your preferred candidate or party, then confirm using a registered fingerprint.',
    selectInstruction: 'Tap one option below to record your selection privately.',
    selectedBadge: 'Selected',
    continueToConfirm: 'Continue to Fingerprint Confirmation',
    changeChoice: 'Change Selection',
    confirmHeading: 'Confirm Your Identity to Cast Vote',
    confirmBody:
      'Your selection is encrypted inside this booth before transmission. Your name and chosen party are never linked or stored together.',
    privacyNotice:
      'Confirmation screen clears automatically and never displays your party choice beside your identity.',
    placeFinger: 'Place Finger on Scanner',
    scanning: 'Verifying fingerprint template and encrypting ballot...',
    encryptingLocally: 'Encrypting ballot locally with RSA-OAEP-256...',
    submitVote: 'Verify Fingerprint & Cast Vote',
    biometricTab: 'Fingerprint Verification',
    altTokenTab: 'Supervised Alternative Token',
    altTokenPrompt: 'If approved by the Polling Officer for unreadable prints, enter the single-use token:',
    altTokenPlaceholder: 'Example: ALT-4F92A1',
    confirmedTitle: 'Vote Recorded Successfully',
    confirmedSubtitle:
      'Your anonymous encrypted ballot has been stored separately from your voter eligibility record.',
    receiptLabel: 'Confirmation Reference',
    matchTimeLabel: 'Total Verification Time',
    secrecyReminder:
      'For your protection, your selected party is omitted from this receipt and cleared from booth memory.',
    nextVoterButton: 'Clear Session for Next Voter',
    networkPausedTitle: 'Voting Paused — Connection Lost',
    networkPausedBody:
      'The secure private network link to the central server is unavailable. No vote is recorded as cast until connectivity is restored.',
    pollingClosedTitle: 'Polling Is Closed',
    pollingClosedBody:
      'This booth is locked because the Election Authority has closed polling for this cycle.',
    deviceFailedTitle: 'Biometric Device Unavailable',
    deviceFailedBody:
      'The assigned optical scanner reported a fault. Voting resumes once the Polling Officer swaps in an authorized standby unit.',
    repeatCycleInstruction:
      'After completing this vote, the terminal clears automatically and is ready for the next voter. Repeat this process until the polling booth is closed.',
    autoResetLabel: 'Automatically readying for the next voter in',
    votersRemainingLabel: 'eligible voters remaining',
    cycleStoppedClosed: 'Polling booth is now closed. No further voting sessions will begin.',
  },
  hi: {
    step1Label: '01. दल चुनें',
    step2Label: '02. बायोमेट्रिक पुष्टि',
    step3Label: '03. मत दर्ज हुआ',
    heading: 'इलेक्ट्रॉनिक मतदान टर्मिनल',
    subheading: 'अपना पसंदीदा दल चुनें, फिर पंजीकृत उंगली के निशान से पुष्टि करें।',
    selectInstruction: 'निजी रूप से चयन करने के लिए नीचे एक विकल्प चुनें।',
    selectedBadge: 'चयनित',
    continueToConfirm: 'फिंगरप्रिंट पुष्टि के लिए आगे बढ़ें',
    changeChoice: 'चयन बदलें',
    confirmHeading: 'मतदान के लिए पहचान की पुष्टि करें',
    confirmBody:
      'आपका मत भेजने से पहले इसी बूथ में एन्क्रिप्ट हो जाता है। आपकी पहचान और चुना गया दल कभी भी साथ संग्रहीत नहीं होते।',
    privacyNotice:
      'पुष्टि स्क्रीन आपकी पहचान के साथ चुना गया दल कभी नहीं दिखाती।',
    placeFinger: 'स्कैनर पर उंगली रखें',
    scanning: 'फिंगरप्रिंट मिलान और मत एन्क्रिप्शन जारी है...',
    encryptingLocally: 'RSA-OAEP-256 से स्थानीय एन्क्रिप्शन जारी...',
    submitVote: 'पहचान सत्यापित करें और मत डालें',
    biometricTab: 'फिंगरप्रिंट सत्यापन',
    altTokenTab: 'वैकल्पिक सत्यापन टोकन',
    altTokenPrompt: 'अस्पष्ट फिंगरप्रिंट होने पर मतदान अधिकारी द्वारा जारी एकल-उपयोग टोकन दर्ज करें:',
    altTokenPlaceholder: 'उदाहरण: ALT-4F92A1',
    confirmedTitle: 'आपका मत सफलतापूर्वक दर्ज हुआ',
    confirmedSubtitle:
      'आपका गुमनाम एन्क्रिप्टेड मत आपकी मतदाता स्थिति से अलग डेटाबेस में सुरक्षित है।',
    receiptLabel: 'पुष्टि संदर्भ संख्या',
    matchTimeLabel: 'कुल सत्यापन समय',
    secrecyReminder:
      'गोपनीयता के लिए इस रसीद पर आपका चुना गया दल नहीं दिखाया जाता।',
    nextVoterButton: 'अगले मतदाता के लिए सत्र साफ करें',
    networkPausedTitle: 'मतदान रोका गया — कनेक्शन बाधित',
    networkPausedBody:
      'सर्वर से सुरक्षित निजी नेटवर्क उपलब्ध नहीं है। कनेक्शन बहाल होने तक कोई मत दर्ज नहीं होगा।',
    pollingClosedTitle: 'मतदान समाप्त है',
    pollingClosedBody:
      'निर्वाचन प्राधिकरण द्वारा मतदान बंद किए जाने के कारण यह बूथ लॉक है।',
    deviceFailedTitle: 'बायोमेट्रिक उपकरण उपलब्ध नहीं',
    deviceFailedBody:
      'निर्धारित स्कैनर में खराबी है। अधिकारी द्वारा अतिरिक्त अधिकृत उपकरण लगाते ही मतदान शुरू होगा।',
    repeatCycleInstruction:
      'यह मत पूर्ण होने के बाद टर्मिनल स्वतः साफ होकर अगले मतदाता के लिए तैयार हो जाएगा। मतदान बूथ बंद होने तक यह प्रक्रिया दोहराएं।',
    autoResetLabel: 'अगले मतदाता के लिए स्वतः तैयार हो रहा है:',
    votersRemainingLabel: 'पात्र मतदाता शेष',
    cycleStoppedClosed: 'मतदान बूथ अब बंद है। कोई अगला मतदान सत्र शुरू नहीं होगा।',
  },
  te: {
    step1Label: '01. పార్టీని ఎంచుకోండి',
    step2Label: '02. బయోమెట్రిక్ నిర్ధారణ',
    step3Label: '03. ఓటు నమోదైంది',
    heading: 'ఎలక్ట్రానిక్ ఓటింగ్ టెర్మినల్',
    subheading: 'మీకు నచ్చిన పార్టీని ఎంచుకుని, నమోదైన వేలిముద్రతో నిర్ధారించండి.',
    selectInstruction: 'మీ ఎంపికను గోప్యంగా నమోదు చేయడానికి ఒక పార్టీని తాకండి.',
    selectedBadge: 'ఎంచుకోబడింది',
    continueToConfirm: 'వేలిముద్ర నిర్ధారణకు కొనసాగండి',
    changeChoice: 'ఎంపిక మార్చండి',
    confirmHeading: 'ఓటు వేయడానికి మీ గుర్తింపును నిర్ధారించండి',
    confirmBody:
      'మీ ఎంపిక ఈ బూత్‌లోనే ఎన్‌క్రిప్ట్ చేయబడుతుంది. మీ గుర్తింపు మరియు ఎంచుకున్న పార్టీ ఎప్పటికీ కలిపి నిల్వ చేయబడవు.',
    privacyNotice:
      'నిర్ధారణ స్క్రీన్ మీ గుర్తింపుతో పాటు ఎంచుకున్న పార్టీని ఎప్పుడూ చూపించదు.',
    placeFinger: 'స్కానర్‌పై వేలు ఉంచండి',
    scanning: 'వేలిముద్ర సరిపోలిక మరియు ఎన్‌క్రిప్షన్ జరుగుతోంది...',
    encryptingLocally: 'RSA-OAEP-256 తో స్థానిక ఎన్‌క్రిప్షన్...',
    submitVote: 'వేలిముద్ర నిర్ధారించి ఓటు వేయండి',
    biometricTab: 'వేలిముద్ర ధృవీకరణ',
    altTokenTab: 'ప్రత్యామ్నాయ టోకెన్',
    altTokenPrompt: 'వేలిముద్ర చదవలేని పక్షంలో పోలింగ్ అధికారి జారీ చేసిన టోకెన్ నమోదు చేయండి:',
    altTokenPlaceholder: 'ఉదాహరణ: ALT-4F92A1',
    confirmedTitle: 'మీ ఓటు విజయవంతంగా నమోదైంది',
    confirmedSubtitle:
      'మీ అనామక ఎన్‌క్రిప్టెడ్ బ్యాలెట్ మీ ఓటర్ వివరాల నుండి వేరుగా నిల్వ చేయబడింది.',
    receiptLabel: 'నిర్ధారణ సంఖ్య',
    matchTimeLabel: 'మొత్తం సమయం',
    secrecyReminder:
      'గోప్యత కోసం ఈ రసీదులో మీరు ఎంచుకున్న పార్టీ చూపించబడదు.',
    nextVoterButton: 'తదుపరి ఓటర్ కోసం క్లియర్ చేయండి',
    networkPausedTitle: 'ఓటింగ్ తాత్కాలికంగా నిలిపివేయబడింది',
    networkPausedBody:
      'సర్వర్‌తో ప్రైవేట్ నెట్‌వర్క్ కనెక్షన్ అందుబాటులో లేదు. కనెక్షన్ పునరుద్ధరించబడే వరకు ఓటు నమోదు కాదు.',
    pollingClosedTitle: 'పోలింగ్ ముగిసింది',
    pollingClosedBody:
      'ఎన్నికల అధికారం పోలింగ్‌ను మూసివేసినందున ఈ బూత్ లాక్ చేయబడింది.',
    deviceFailedTitle: 'బయోమెట్రిక్ పరికరం అందుబాటులో లేదు',
    deviceFailedBody:
      'స్కానర్‌లో లోపం తలెత్తింది. పోలింగ్ అధికారి అదనపు పరికరాన్ని అమర్చిన వెంటనే పోలింగ్ తిరిగి ప్రారంభమవుతుంది.',
    repeatCycleInstruction:
      'ఈ ఓటు పూర్తయిన వెంటనే టెర్మినల్ స్వయంచాలకంగా క్లియర్ అయి తదుపరి ఓటర్‌కు సిద్ధమవుతుంది. పోలింగ్ బూత్ మూసివేసే వరకు ఈ ప్రక్రియను పునరావృతం చేయండి.',
    autoResetLabel: 'తదుపరి ఓటర్ కోసం స్వయంచాలకంగా సిద్ధమవుతోంది:',
    votersRemainingLabel: 'అర్హులైన ఓటర్లు మిగిలి ఉన్నారు',
    cycleStoppedClosed: 'పోలింగ్ బూత్ ఇప్పుడు మూసివేయబడింది. తదుపరి ఓటింగ్ సెషన్లు ప్రారంభించబడవు.',
  },
};

export const FINGER_LABELS: Record<string, string> = {
  right_thumb: 'Right Thumb',
  right_index: 'Right Index',
  right_middle: 'Right Middle',
  left_thumb: 'Left Thumb',
  left_index: 'Left Index',
  left_middle: 'Left Middle',
};
