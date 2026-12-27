// النص الافتراضي لصفحات المتجر. بيظهر لحد ما الأدمن يكتب نصه من
// لوحة التحكم ← الإعدادات ← صفحات المتجر.
//
// التنسيق بسيط:
//   ## عنوان        → عنوان فرعي
//   - نقطة          → قائمة
//   سطر فاضي        → فقرة جديدة
// المتغيرات: {store} {whatsapp} {email} {freeShip}   ({email} = إيميل التواصل العام)

export const STORE_PAGES = {
  privacy: {
    titleAr: "سياسة الخصوصية",
    titleEn: "Privacy Policy",
    ar: `نحن في {store} نحترم خصوصيتك. توضح هذه الصفحة البيانات التي نجمعها وكيف نستخدمها.

## البيانات التي نجمعها
- الاسم ورقم الهاتف والبريد الإلكتروني عند التسجيل أو الطلب.
- عنوان التوصيل والإمارة، والموقع على الخريطة إذا اخترت مشاركته.
- تفاصيل الطلبات وسجل الشراء.
- بيانات تقنية عامة مثل نوع المتصفح، لتحسين الموقع.

## كيف نستخدم بياناتك
- تجهيز طلبك وتوصيله والتواصل معك بخصوصه.
- إرسال تأكيد الطلب وتحديثات حالته.
- إدارة نقاط الولاء والكوبونات.
- تحسين خدماتنا ومنتجاتنا.

## الدفع
لا نخزّن بيانات بطاقتك. الدفع بالبطاقة يتم عبر مزوّد دفع مرخّص وآمن، ولا تصلنا أرقام البطاقات.

## مشاركة البيانات
لا نبيع بياناتك. نشاركها فقط مع شركات التوصيل ومزوّد الدفع بالقدر اللازم لإتمام طلبك، أو إذا طلبتها جهة رسمية وفق القانون.

## حقوقك
من صفحة حسابي ← الأمان، فيك تنزّل نسخة من بياناتك أو تحذف حسابك بأي وقت، أو تتواصل معنا. الفواتير بتضل محفوظة المدة اللي بيطلبها القانون الضريبي.

## التواصل
لأي سؤال عن الخصوصية: واتساب {whatsapp}`,
    en: `At {store} we respect your privacy. This page explains what data we collect and how we use it.

## Data we collect
- Your name, phone number and email when you register or order.
- Delivery address and emirate, and your map location if you choose to share it.
- Order details and purchase history.
- General technical data such as browser type, to improve the site.

## How we use your data
- To prepare and deliver your order and contact you about it.
- To send order confirmations and status updates.
- To manage loyalty points and coupons.
- To improve our services and products.

## Payments
We do not store your card details. Card payments are processed by a licensed, secure payment provider; card numbers never reach us.

## Sharing
We never sell your data. We share it only with delivery partners and the payment provider as needed to complete your order, or with authorities when required by law.

## Your rights
From My Account → Security you can download a copy of your data or delete your account at any time, or contact us. Invoices are kept for the period tax law requires.

## Contact
Privacy questions: WhatsApp {whatsapp}`,
  },

  terms: {
    titleAr: "الشروط والأحكام",
    titleEn: "Terms & Conditions",
    ar: `باستخدامك لموقع {store} وإتمام طلب، فأنت توافق على الشروط التالية.

## الطلبات
- يتأكد الطلب بعد استلامك رسالة التأكيد.
- نحتفظ بحق إلغاء أي طلب في حال نفاد المخزون أو وجود خطأ في السعر، ونعيد أي مبلغ مدفوع كاملاً.

## الأسعار
- جميع الأسعار بالدرهم الإماراتي (د.إ).
- الأسعار شاملة ضريبة القيمة المضافة ما لم يُذكر غير ذلك.
- قد تتغير الأسعار والعروض دون إشعار مسبق، ولا يؤثر ذلك على الطلبات المؤكدة.

## الدفع
- الدفع عند الاستلام، أو تحويل بنكي، أو بطاقة بنكية عند توفرها.
- في التحويل البنكي، يتم تجهيز الطلب بعد التأكد من وصول المبلغ.

## التوصيل
- نوصل لجميع إمارات الدولة.
- التوصيل مجاني للطلبات فوق {freeShip} درهم، وتظهر رسوم التوصيل قبل تأكيد الطلب.
- مدة التوصيل تقديرية وقد تتأخر لظروف خارجة عن إرادتنا.

## الحساب
أنت مسؤول عن سرية كلمة المرور الخاصة بحسابك وعن صحة البيانات التي تدخلها.

## القانون المطبق
تخضع هذه الشروط لقوانين دولة الإمارات العربية المتحدة.

## التواصل
واتساب {whatsapp}`,
    en: `By using the {store} website and placing an order, you agree to the following terms.

## Orders
- An order is confirmed once you receive the confirmation message.
- We may cancel an order if an item is out of stock or mispriced, and will refund any amount paid in full.

## Prices
- All prices are in UAE dirhams (AED).
- Prices include VAT unless stated otherwise.
- Prices and offers may change without notice; confirmed orders are not affected.

## Payment
- Cash on delivery, bank transfer, or card where available.
- Bank-transfer orders are prepared once the payment is received.

## Delivery
- We deliver to all emirates.
- Delivery is free on orders over AED {freeShip}; any delivery fee is shown before you confirm.
- Delivery times are estimates and may be delayed by circumstances beyond our control.

## Your account
You are responsible for keeping your password safe and for the accuracy of the details you enter.

## Governing law
These terms are governed by the laws of the United Arab Emirates.

## Contact
WhatsApp {whatsapp}`,
  },

  returns: {
    titleAr: "سياسة الإرجاع والاستبدال",
    titleEn: "Returns & Exchanges",
    ar: `رضاك يهمنا. إذا لم يعجبك المنتج، يمكنك إرجاعه أو استبداله.

## المدة
خلال 7 أيام من تاريخ الاستلام.

## الشروط
- أن يكون المنتج بحالته الأصلية، غير مستخدم، ومع التغليف والملصقات.
- إرفاق رقم الطلب.
- لا يمكن إرجاع المنتجات المستخدمة أو التالفة بسبب سوء الاستخدام.

## منتج تالف أو خاطئ
إذا وصلك منتج تالف أو غير الذي طلبته، تواصل معنا خلال 48 ساعة مع صورة للمنتج، ونستبدله أو نعيد المبلغ دون أي رسوم.

## استرجاع المبلغ
- الدفع بالبطاقة: يعود المبلغ لنفس البطاقة خلال 5 إلى 14 يوم عمل حسب البنك.
- الدفع عند الاستلام أو التحويل: يعود المبلغ بتحويل بنكي خلال 7 أيام عمل.

## كيف تطلب الإرجاع
راسلنا على واتساب {whatsapp} برقم الطلب وسبب الإرجاع، وسنرتب استلام المنتج.`,
    en: `Your satisfaction matters. If you're not happy with a product, you can return or exchange it.

## Time limit
Within 7 days of delivery.

## Conditions
- The item must be unused, in its original condition, with packaging and tags.
- Include your order number.
- Used items, or items damaged by misuse, cannot be returned.

## Damaged or wrong item
If you receive a damaged or wrong item, contact us within 48 hours with a photo and we'll replace it or refund you at no cost.

## Refunds
- Card payments: refunded to the same card within 5–14 business days, depending on your bank.
- Cash on delivery or bank transfer: refunded by bank transfer within 7 business days.

## How to request a return
Message us on WhatsApp {whatsapp} with your order number and the reason, and we'll arrange pickup.`,
  },

  faq: {
    titleAr: "الأسئلة الشائعة",
    titleEn: "FAQ",
    ar: `## كم يستغرق التوصيل؟
عادة من 1 إلى 3 أيام عمل حسب الإمارة. يمكنك اختيار موعد التوصيل عند الطلب إذا كانت الخدمة متاحة.

## كم رسوم التوصيل؟
التوصيل مجاني للطلبات فوق {freeShip} درهم. تظهر الرسوم في السلة قبل تأكيد الطلب.

## ما طرق الدفع المتاحة؟
الدفع عند الاستلام، والتحويل البنكي، والبطاقة البنكية عند توفرها.

## هل أحتاج حساب لأطلب؟
لا، يمكنك الطلب كزائر. لكن الحساب يتيح لك متابعة طلباتك وجمع نقاط الولاء.

## كيف تعمل نقاط الولاء؟
تكسب نقاطاً مع كل طلب، ويمكنك استبدالها بخصم على طلباتك القادمة من صفحة السلة.

## كيف أتابع طلبي؟
من صفحة "طلباتي" إذا كان لديك حساب، أو تواصل معنا على واتساب برقم الطلب.

## هل يمكنني إرجاع المنتج؟
نعم، خلال 7 أيام من الاستلام. التفاصيل في صفحة سياسة الإرجاع.

## كيف أتواصل معكم؟
واتساب {whatsapp}`,
    en: `## How long does delivery take?
Usually 1–3 business days depending on the emirate. You can pick a delivery slot at checkout when available.

## How much is delivery?
Free on orders over AED {freeShip}. Any fee is shown in the cart before you confirm.

## Which payment methods do you accept?
Cash on delivery, bank transfer, and card where available.

## Do I need an account to order?
No, you can check out as a guest. An account lets you track orders and collect loyalty points.

## How do loyalty points work?
You earn points with every order and can redeem them for a discount on future orders from the cart page.

## How do I track my order?
From "My Orders" if you have an account, or message us on WhatsApp with your order number.

## Can I return a product?
Yes, within 7 days of delivery. See the Returns page for details.

## How can I contact you?
WhatsApp {whatsapp}`,
  },
};

// اسم الحقل بالإعدادات لكل صفحة (عربي / إنجليزي)
export const PAGE_SETTING_KEYS = {
  privacy: ["pagePrivacy", "pagePrivacyEn"],
  terms:   ["pageTerms",   "pageTermsEn"],
  returns: ["pageReturns", "pageReturnsEn"],
  faq:     ["pageFaq",     "pageFaqEn"],
};
