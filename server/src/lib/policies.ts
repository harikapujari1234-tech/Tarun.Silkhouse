import { prisma } from '../db.ts';
import { bump } from './cache.ts';

/** The store's own policy, About and care pages. Edits saved in Admin → Pages take precedence. */
export const policies: { slug: string; title: string; body: string }[] = [
  {
    slug: 'shipping',
    title: 'Shipping Policy',
    body: `<p>At <strong>Tarun Silk House</strong>, we are committed to delivering your favourite sarees safely and conveniently to your doorstep. Every order is carefully checked and packed to ensure your sarees reach you in excellent condition.</p>
<h2>1. Order Processing</h2>
<p>Once your order is confirmed, we begin processing it for dispatch. Every saree is carefully checked and packed before being handed over to our courier partners.</p>
<h2>2. Shipping &amp; Delivery Timelines</h2>
<h3>Prepaid Orders</h3>
<ul><li>Prepaid orders are shipped through our designated courier partners.</li><li>Estimated delivery time is <strong>2–3 business days after dispatch</strong>, depending on the delivery location.</li><li>If there is a delay, it may be due to an issue while processing your order. Contact us directly on WhatsApp at <a href="https://wa.me/919128285757">9128285757</a> for help.</li></ul>
<h3>Cash on Delivery (COD) Orders</h3>
<ul><li>COD orders require an advance payment of <strong>20% of the total order value</strong>.</li><li>The remaining amount must be paid at the time of delivery.</li><li>COD orders are generally delivered within <strong>7–8 business days</strong>, depending on the delivery location.</li><li>Applicable delivery and COD charges must also be paid at the time of delivery, along with the remaining order amount.</li></ul>
<p>Please note that delivery timelines are estimates and may vary depending on your location, courier availability, and unforeseen circumstances.</p>
<h2>3. Shipping Charges</h2>
<h3>Prepaid Orders</h3>
<ul><li>Enjoy <strong>free shipping</strong> on all prepaid orders.</li></ul>
<h3>Cash on Delivery (COD) Orders</h3>
<ul><li>COD and delivery charges are approximately <strong>₹500 or more</strong>, depending on the total amount payable at the time of delivery.</li><li>These charges may vary based on the order value and applicable courier charges.</li><li>The applicable charges will be communicated to you before your order is confirmed.</li><li>Customers must pay the remaining order amount along with the applicable delivery and COD charges upon delivery.</li></ul>
<h2>4. Order Tracking</h2>
<p>Once your order is dispatched, tracking details will be shared with you so you can track your shipment. Please allow some time for the tracking information to become active on the courier partner's website.</p>
<h2>5. Delivery Address</h2>
<p>Customers are requested to provide a complete and accurate delivery address, including their full name, contact number, PIN code, and other necessary address details.</p>
<p>Please ensure that all information is correct when placing your order to avoid delivery issues or delays.</p>
<h2>6. Delayed or Undelivered Shipments</h2>
<p>We strive to deliver every order within the estimated timeframe. However, occasional delays may occur due to courier-related issues, public holidays, weather conditions, or other circumstances beyond our control.</p>
<p>If your order is delayed or you experience any delivery-related issues, please contact us for assistance.</p>
<h2>7. International Shipping</h2>
<p>We accept international orders, subject to shipping availability.</p>
<ul><li>Estimated international delivery time is <strong>7–10 business days</strong>, depending on the destination country and courier service.</li><li>International shipping charges vary depending on the destination and shipment details.</li><li>Any applicable customs duties, import taxes, or additional charges imposed by the destination country are the customer's responsibility unless otherwise agreed.</li></ul>
<p>Please contact us before placing an international order to confirm shipping charges and delivery details.</p>
<h2>8. Damaged or Incorrect Products</h2>
<p>At Tarun Silk House, we take great care in packing and dispatching your orders.</p>
<p>If you receive a damaged product or an incorrect item, please contact us with clear photographs or an unboxing video as soon as possible after delivery.</p>
<p>Our team will review the issue and assist you in accordance with our <a href="/pages/returns">Return &amp; Exchange Policy</a>. Exchanges are permitted only in cases involving damaged products or incorrect items received.</p>
<h2>9. Contact Us</h2>
<p>We are always happy to assist you with any questions regarding orders, shipping, delivery, tracking, or other concerns.</p>
<p><strong>Phone / WhatsApp:</strong> <a href="tel:+919128285757">9128285757</a> (<a href="https://wa.me/919128285757">WhatsApp</a>)<br><strong>Email:</strong> <a href="/pages/contact">Please contact us at our official business email address.</a></p>
<p>Our team will be happy to assist you and provide the necessary support.</p>
<p>Thank you for choosing <strong>Tarun Silk House</strong>. We appreciate your trust and look forward to bringing beautiful sarees to your wardrobe.</p>
<p><strong>Tarun Silk House – Tradition, Elegance &amp; Trust.</strong></p>`,
  },
  {
    slug: 'returns',
    title: 'Return & Exchange Policy',
    body: `<p>At Tarun Silk House, we take pride in offering beautiful sarees with care and attention to quality. Every order is carefully checked and packed before dispatch to ensure our customers receive their products in good condition.</p>
<p>Please read our Return &amp; Exchange Policy carefully before placing your order.</p>
<h2>1. No Return Policy</h2>
<p><strong>We do not accept returns or offer refunds for purchased products.</strong></p>
<p>Once an order has been delivered, it cannot be returned for reasons such as a change of mind, personal preference, colour preference, or any other reason not covered under our exchange policy.</p>
<p>We request customers to review the product details, images, descriptions, and price carefully before placing an order.</p>
<h2>2. Exchange Eligibility</h2>
<p>At Tarun Silk House, exchanges are accepted only in the following situations:</p>
<ul><li><strong>Damaged Product:</strong> If the saree is received in a damaged condition.</li><li><strong>Wrong Product Delivered:</strong> If you receive a product different from the one you ordered.</li></ul>
<p>Exchanges are not accepted for any other reasons.</p>
<h2>3. Conditions for Exchange</h2>
<p>To be eligible for an exchange, the following conditions must be met:</p>
<ul><li>The issue must be reported within <strong>48 hours of delivery</strong>.</li><li>Customers must provide clear photographs and an unboxing video showing the product and the reported issue.</li><li>The saree must not have been used, washed, altered, or damaged after delivery.</li><li>The original packaging, tags, and other included items must be retained wherever applicable.</li><li>The reported issue will be reviewed by our team before an exchange is approved.</li></ul>
<p>Failure to provide sufficient evidence or report the issue within the specified timeframe may affect exchange eligibility.</p>
<h2>4. Non-Eligible Exchange Requests</h2>
<p>Exchange requests will not be accepted for:</p>
<ul><li>Change of mind after placing an order.</li><li>Colour variations caused by lighting, photography, or differences in screen displays.</li><li>Minor variations in colour, design, weave, texture, or finish that are characteristic of traditional handloom sarees.</li><li>Differences in appearance due to individual screen settings.</li><li>Products damaged due to improper handling, washing, ironing, or use after delivery.</li><li>Products that have been used, altered, or are missing their original tags or packaging.</li><li>Requests made outside the specified reporting period.</li></ul>
<p>Please note that traditional sarees may have minor variations in weaving, texture, and finish. Such variations are part of the character of the product and do not necessarily indicate a defect.</p>
<h2>5. How to Request an Exchange</h2>
<p>If you receive a damaged or incorrect product, please follow these steps:</p>
<p><strong>Step 1:</strong> Contact us within 48 hours of receiving your order.</p>
<p><strong>Step 2:</strong> Share your order details, registered contact number, and a brief description of the issue.</p>
<p><strong>Step 3:</strong> Provide clear photographs and an unboxing video showing the damage or incorrect product received.</p>
<p><strong>Step 4:</strong> Our team will review the information and confirm whether the exchange request is eligible.</p>
<p><strong>Step 5:</strong> Once approved, we will communicate the next steps for returning the product and arranging the exchange.</p>
<p>Please do not send any product back without receiving confirmation and return instructions from our team.</p>
<h2>6. Exchange Shipping Charges</h2>
<p>If an exchange is approved because the customer received a damaged or incorrect product, Tarun Silk House will coordinate the exchange process and communicate the applicable shipping arrangements to the customer.</p>
<p>Any shipping charges applicable to the approved exchange will be communicated before the exchange is processed.</p>
<h2>7. Refund Policy</h2>
<p><strong>We do not offer refunds or accept returns for change-of-mind requests or personal preferences.</strong></p>
<p>Where an exchange is approved, our standard resolution is an exchange of the product rather than a refund.</p>
<p>If an exchange cannot be completed, or if another resolution is required by applicable law, we will communicate the available options to the customer.</p>
<h2>8. Order Cancellation</h2>
<p>Once an order has been processed or dispatched, cancellation may not be possible.</p>
<p>For cancellation requests before dispatch, please contact our team as soon as possible. We will review the request based on the order's processing status.</p>
<p>For COD orders, customers are requested to place orders only when they are certain about their purchase.</p>
<h2>9. Delivery Inspection</h2>
<p>We encourage all customers to inspect their parcel upon delivery and record an unboxing video while opening it.</p>
<p>An unboxing video helps us verify claims involving damaged or incorrect products and allows our team to resolve eligible issues more efficiently.</p>
<h2>10. Contact Us</h2>
<p>For questions or assistance regarding returns and exchanges, please contact us using the details below:</p>
<p><strong>Phone / WhatsApp:</strong> <a href="tel:+919128285757">9128285757</a> (<a href="https://wa.me/919128285757">WhatsApp</a>)<br><strong>Email:</strong> <a href="/pages/contact">Please contact us through our official business email address.</a></p>
<p>Our team will review your concern and guide you through the exchange process.</p>
<p>Thank you for choosing <strong>Tarun Silk House</strong>. We appreciate your trust and understanding.</p>
<p><strong>Tarun Silk House – Tradition, Elegance &amp; Trust.</strong></p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    body: `<p><em>Last updated: 2 January 2027</em></p>
<p>At Tarun Silk House, we value your trust and respect your privacy. This Privacy Policy explains how we collect, use, store, and protect your personal information when you visit our website, place an order, or contact us.</p>
<p>By using our website, you agree to the practices described in this Privacy Policy.</p>
<h2>1. Information We Collect</h2>
<p>When you visit our website or place an order with Tarun Silk House, we may collect the following information:</p>
<h3>Personal Information</h3>
<ul><li>Full name</li><li>Mobile number</li><li>Email address</li><li>Billing and shipping address</li><li>PIN code and delivery location</li></ul>
<h3>Order Information</h3>
<ul><li>Products purchased</li><li>Order history and transaction details</li><li>Payment status and order confirmation details</li><li>Delivery and shipping information</li></ul>
<h3>Payment Information</h3>
<p>Payments are processed through the applicable payment service providers. We may receive payment confirmation and transaction reference details to manage your orders.</p>
<p>We do not intend to collect or store your full card details, banking passwords, UPI PINs, or other confidential payment authentication information.</p>
<h3>Technical Information</h3>
<p>When you browse our website, certain technical information may be collected automatically, including your IP address, browser type, device information, and website usage data, depending on the website features and technologies enabled.</p>
<h2>2. How We Use Your Information</h2>
<p>We use the information collected for legitimate business purposes, including:</p>
<ul><li>Processing and confirming your orders.</li><li>Arranging shipping and delivering products to your address.</li><li>Contacting you regarding orders, payments, and delivery updates.</li><li>Providing customer support and resolving complaints.</li><li>Processing eligible exchanges for damaged or incorrect products.</li><li>Maintaining transaction records and preventing fraudulent activities.</li><li>Improving our website, products, and customer experience.</li><li>Complying with applicable legal and regulatory requirements.</li></ul>
<p>We may also send promotional messages or updates where permitted by applicable law and, where required, with your consent. You may opt out of promotional communications.</p>
<h2>3. Sharing of Information</h2>
<p>Tarun Silk House does not sell your personal information to third parties.</p>
<p>However, we may share relevant information with trusted service providers when necessary to operate our business, including:</p>
<ul><li><strong>Courier and logistics partners:</strong> To deliver your orders.</li><li><strong>Payment service providers:</strong> To process and verify payments.</li><li><strong>Website and technology providers:</strong> To maintain and operate our website.</li><li><strong>Customer support services:</strong> To respond to your queries and resolve issues.</li><li><strong>Legal and regulatory authorities:</strong> Where disclosure is required by applicable law or a valid legal request.</li></ul>
<p>We share only the information reasonably necessary for the relevant purpose, subject to applicable legal requirements.</p>
<h2>4. Payment Security</h2>
<p>We aim to ensure that transactions made through our website are handled securely.</p>
<p>Online payments may be processed through third-party payment gateways. Such providers may process your payment information in accordance with their own privacy policies and security practices.</p>
<p>Customers should never share their UPI PIN, banking password, OTP, or other confidential payment credentials with anyone claiming to represent Tarun Silk House.</p>
<h2>5. Cookies and Website Technologies</h2>
<p>Our website may use cookies and similar technologies to improve website functionality and understand how visitors use our services.</p>
<p>These technologies may help us:</p>
<ul><li>Remember preferences.</li><li>Maintain shopping cart functionality.</li><li>Understand website traffic and performance.</li><li>Improve the browsing experience.</li></ul>
<p>You may be able to manage or disable cookies through your browser settings. However, disabling certain cookies may affect some website features.</p>
<p>The types of cookies used will depend on the technologies enabled on our website.</p>
<h2>6. Data Storage and Security</h2>
<p>We take reasonable technical and organisational measures to protect your personal information against unauthorised access, misuse, loss, alteration, or disclosure.</p>
<p>Access to personal information is limited to authorised persons and service providers who need it for legitimate business purposes.</p>
<p>Although we take reasonable precautions, no method of electronic storage or internet transmission can be guaranteed to be completely secure.</p>
<h2>7. Data Retention</h2>
<p>We retain personal information only for as long as reasonably necessary to fulfil the purposes described in this policy, including processing orders, providing customer support, maintaining business records, resolving disputes, and meeting applicable legal requirements.</p>
<p>When information is no longer required, we will take appropriate steps to delete it or otherwise handle it in accordance with applicable law.</p>
<h2>8. Your Privacy Rights</h2>
<p>Subject to applicable law, you may have the right to:</p>
<ul><li>Request access to your personal information.</li><li>Request correction of inaccurate or incomplete information.</li><li>Request deletion of personal information where legally permissible.</li><li>Withdraw consent where processing is based on consent.</li><li>Raise concerns regarding the use of your personal information.</li><li>Submit a privacy-related complaint or grievance.</li></ul>
<p>Certain information may need to be retained where required by law or necessary to establish, exercise, or defend legal claims.</p>
<p>To exercise your rights or raise a privacy concern, please contact us using the details provided below.</p>
<h2>9. Third-Party Websites</h2>
<p>Our website may contain links to third-party websites or services, such as payment gateways and courier tracking pages.</p>
<p>Tarun Silk House is not responsible for the privacy practices or content of external websites. We encourage customers to review the privacy policies of those services before sharing personal information with them.</p>
<h2>10. Children's Privacy</h2>
<p>Our website and services are intended for individuals who can legally enter into transactions under applicable law.</p>
<p>We do not knowingly seek to collect personal information from children in violation of applicable legal requirements. If we become aware that personal information has been collected unlawfully, we will take appropriate steps in accordance with applicable law.</p>
<h2>11. Changes to This Privacy Policy</h2>
<p>Tarun Silk House may update this Privacy Policy from time to time to reflect changes in our business practices, website features, or legal requirements.</p>
<p>Any updated version will be published on this page with a revised date. We encourage customers to review this page periodically.</p>
<h2>12. Contact Us</h2>
<p>If you have any questions, concerns, or requests regarding this Privacy Policy or the handling of your personal information, please contact us:</p>
<p><strong>Business Name:</strong> Tarun Silk House<br><strong>Phone / WhatsApp:</strong> <a href="tel:+919128285757">9128285757</a> (<a href="https://wa.me/919128285757">WhatsApp</a>)<br><strong>Email:</strong> <a href="/pages/contact">Please refer to our official business email address.</a></p>
<p>We will review your concern and respond in accordance with applicable requirements.</p>
<p>Thank you for trusting Tarun Silk House.</p>
<p><strong>Tarun Silk House – Tradition, Elegance &amp; Trust.</strong></p>`,
  },
  {
    slug: 'terms',
    title: 'Terms of Service',
    body: `<p><em>Last updated: 2 January 2027</em></p>
<p>Welcome to Tarun Silk House. These Terms of Service govern your access to and use of our website and the purchase of products offered through it.</p>
<p>By visiting our website, placing an order, or using our services, you agree to these terms. Please read them carefully before making a purchase.</p>
<h2>1. General Information</h2>
<p>Tarun Silk House is an online saree business offering sarees and related products to customers.</p>
<p>Throughout these terms, the words "we", "us", and "our" refer to Tarun Silk House. The terms "you" and "your" refer to customers and visitors using our website.</p>
<p>We reserve the right to update these terms when necessary. Any updated version will be published on our website.</p>
<h2>2. Eligibility to Purchase</h2>
<p>By placing an order on our website, you confirm that you are legally capable of entering into a binding transaction under applicable law.</p>
<p>You agree to provide accurate, complete, and up-to-date information when placing an order.</p>
<h2>3. Product Information</h2>
<p>We make reasonable efforts to display our sarees accurately, including their colours, designs, patterns, fabric details, and other product information.</p>
<p>However, the following variations may occur:</p>
<ul><li>Colours may appear slightly different due to lighting, photography, and individual screen settings.</li><li>Traditional sarees may have minor variations in weave, texture, design, or finish.</li><li>Product availability may change depending on stock and supplier availability.</li></ul>
<p>Such variations do not automatically indicate that a product is defective or incorrect.</p>
<p>If a product has a material discrepancy from its description or is otherwise defective, the matter will be handled in accordance with our applicable policies and legal obligations.</p>
<h2>4. Pricing and Payments</h2>
<p>All product prices will be displayed on the website in the applicable currency.</p>
<p>We aim to ensure that product prices and other charges are displayed accurately. If a pricing error occurs, we will take appropriate steps to resolve it and communicate with the customer before proceeding with the affected order.</p>
<p>Available payment methods may include prepaid online payments and Cash on Delivery (COD), depending on the order and delivery location.</p>
<p>Customers are responsible for paying the applicable product price and any disclosed shipping or COD charges.</p>
<h2>5. Prepaid Orders</h2>
<p>Prepaid orders require full payment at the time of purchase.</p>
<p>Prepaid orders qualify for free shipping under our current shipping policy.</p>
<p>Orders will be processed after payment confirmation, subject to product availability and successful order verification.</p>
<h2>6. Cash on Delivery (COD) Orders</h2>
<p>For eligible COD orders:</p>
<ul><li>An advance payment of 20% of the total order value is required.</li><li>The remaining order amount must be paid upon delivery.</li><li>Applicable COD and delivery charges must also be paid upon delivery.</li><li>COD and delivery charges are approximately ₹500 or more and may vary depending on the amount payable and applicable courier charges.</li><li>The applicable charges will be communicated before order confirmation.</li></ul>
<p>Customers are requested to place COD orders only when they are reasonably certain about completing the purchase.</p>
<p>Any cancellation, refund, or other request relating to a COD order will be handled in accordance with our published policies and applicable law.</p>
<h2>7. Order Confirmation and Acceptance</h2>
<p>After placing an order, you may receive an order confirmation through the contact details provided.</p>
<p>An order confirmation acknowledges receipt of your order but does not necessarily guarantee final acceptance or dispatch.</p>
<p>We reserve the right to review or decline an order where reasonably necessary, including in cases involving product unavailability, suspected fraudulent activity, incorrect pricing, or inaccurate order information.</p>
<p>If payment has already been collected for an order that cannot be fulfilled, any applicable refund will be handled in accordance with the law and our policies.</p>
<h2>8. Shipping and Delivery</h2>
<p>Orders are shipped through our designated courier partners.</p>
<p>Our estimated delivery timelines are:</p>
<ul><li><strong>Prepaid Orders:</strong> Approximately 2–3 business days after dispatch.</li><li><strong>COD Orders:</strong> Approximately 7–8 business days, depending on the delivery location.</li><li><strong>International Orders:</strong> Approximately 7–10 business days, depending on the destination and courier service.</li></ul>
<p>These timelines are estimates and may vary due to courier operations, weather, public holidays, customs clearance, or other circumstances.</p>
<p>Customers must provide a complete and accurate shipping address and contact number.</p>
<p>For further information, please refer to our <a href="/pages/shipping">Shipping Policy</a>.</p>
<h2>9. Cancellation Policy</h2>
<p>Customers who wish to cancel an order should contact us as soon as possible.</p>
<p>Cancellation requests made before processing or dispatch may be considered, depending on the order status.</p>
<p>Once an order has been processed or dispatched, cancellation may not be possible.</p>
<p>Any cancellation, refund, or adjustment of advance payments will be handled in accordance with our published policies and applicable legal requirements.</p>
<h2>10. Return and Exchange Policy</h2>
<p><strong>Tarun Silk House does not accept routine returns or change-of-mind returns.</strong></p>
<p>Exchanges are generally accepted only when:</p>
<ul><li>A damaged product is received.</li><li>An incorrect product is delivered.</li></ul>
<p>Customers must report the issue within 48 hours of delivery and provide the relevant photographs, unboxing video, and order details for verification.</p>
<p>Products must not have been used, washed, or altered after delivery.</p>
<p>Our team will review eligible requests and communicate the next steps.</p>
<p>This policy does not exclude any remedies that may be available to customers under applicable law.</p>
<p>For complete details, please refer to our <a href="/pages/returns">Return &amp; Exchange Policy</a>.</p>
<h2>11. International Orders</h2>
<p>International orders are subject to shipping availability and destination-specific requirements.</p>
<p>Customers placing international orders are responsible for reviewing the applicable shipping charges and delivery estimates before confirming their purchase.</p>
<p>Customs duties, import taxes, and other charges imposed by the destination country may be payable by the customer unless otherwise agreed.</p>
<p>International orders may experience additional delays due to customs clearance or local delivery procedures.</p>
<h2>12. Promotions and Offers</h2>
<p>From time to time, Tarun Silk House may offer discounts, promotions, or special offers.</p>
<p>Promotional offers may be subject to specific eligibility criteria, validity periods, and other conditions communicated at the time of the offer.</p>
<p>Unless expressly stated otherwise, offers cannot be combined with other promotions or exchanged for cash.</p>
<p>All promotions will be conducted in accordance with applicable law.</p>
<h2>13. Intellectual Property</h2>
<p>All original content displayed on our website, including product photographs, images, logos, text, graphics, branding, and other materials owned by Tarun Silk House, is protected by applicable intellectual property laws.</p>
<p>You may not copy, reproduce, distribute, modify, publish, or commercially use our content without prior written permission, except where permitted by law.</p>
<p>Unauthorised use of our intellectual property may result in appropriate legal action.</p>
<h2>14. Customer Conduct</h2>
<p>When using our website, you agree not to:</p>
<ul><li>Provide false or misleading information.</li><li>Use the website for fraudulent or unlawful purposes.</li><li>Attempt to interfere with the website's operation or security.</li><li>Misuse payment systems or attempt unauthorised transactions.</li><li>Copy or misuse website content in violation of applicable rights.</li></ul>
<p>We reserve the right to take appropriate action where misuse is identified, subject to applicable law.</p>
<h2>15. Third-Party Services</h2>
<p>Our website may use third-party services for payment processing, shipping, analytics, and other business operations.</p>
<p>These services may be governed by their own terms and privacy policies.</p>
<p>Tarun Silk House is not responsible for independent third-party services beyond the responsibilities imposed on us by applicable law.</p>
<h2>16. Limitation of Liability</h2>
<p>We make reasonable efforts to maintain accurate product information and provide a reliable shopping experience.</p>
<p>To the extent permitted by applicable law, Tarun Silk House will not be liable for indirect or consequential losses arising from circumstances beyond our reasonable control.</p>
<p>Nothing in these terms excludes or limits liability that cannot legally be excluded or limited, including applicable consumer rights and remedies.</p>
<h2>17. Privacy</h2>
<p>Your personal information is handled in accordance with our <a href="/pages/privacy">Privacy Policy</a>.</p>
<p>By using our website, you acknowledge that you have had the opportunity to review our <a href="/pages/privacy">Privacy Policy</a> and understand how your information may be processed for order fulfilment, customer support, and other disclosed purposes.</p>
<p>Where consent is required by law, it will be obtained as applicable.</p>
<h2>18. Changes to These Terms</h2>
<p>We may revise these Terms of Service from time to time to reflect changes in our business practices, website features, or legal requirements.</p>
<p>Updated terms will be published on this page with a revised date.</p>
<p>Your continued use of the website after updated terms take effect will be subject to applicable law and any consent requirements.</p>
<h2>19. Governing Law and Disputes</h2>
<p>These Terms of Service are governed by the applicable laws of India.</p>
<p>Any disputes arising from the use of our website or the purchase of our products will be addressed in accordance with applicable Indian law.</p>
<p>Nothing in these terms limits a customer's right to seek relief from a consumer forum, court, or other authority with jurisdiction under applicable law.</p>
<h2>20. Contact Information</h2>
<p>If you have questions about these Terms of Service, orders, payments, shipping, or other concerns, please contact us.</p>
<p><strong>Business Name:</strong> Tarun Silk House<br><strong>Phone / WhatsApp:</strong> <a href="tel:+919128285757">9128285757</a> (<a href="https://wa.me/919128285757">WhatsApp</a>)<br><strong>Email:</strong> <a href="/pages/contact">Please refer to our official business email address.</a></p>
<p>Our team will be happy to assist you with your queries.</p>
<p>Thank you for choosing Tarun Silk House.</p>
<p><strong>Tarun Silk House – Tradition, Elegance &amp; Trust.</strong></p>`,
  },
  {
    slug: 'refunds',
    title: 'Cancellation Policy',
    body: `<p><em>Last updated: 2 January 2027</em></p>
<p>At Tarun Silk House, we carefully process every order to ensure our customers receive their sarees in excellent condition. Please read our Cancellation Policy carefully before placing an order.</p>
<h2>1. Order Cancellation Before Dispatch</h2>
<p>Customers who wish to cancel an order must contact us as soon as possible.</p>
<ul><li>Cancellation requests made before order processing or dispatch may be accepted.</li><li>Once an order has been processed or dispatched, cancellation may not be possible.</li><li>All cancellation requests are subject to order status and confirmation from our team.</li></ul>
<p>We recommend contacting us immediately if you wish to cancel your order.</p>
<h2>2. Cancellation of Prepaid Orders</h2>
<p>For prepaid orders, customers must contact us to request cancellation.</p>
<ul><li>If the cancellation is approved before processing or dispatch, the applicable refund will be initiated to the original payment method.</li><li>If the order has already been dispatched, cancellation may not be possible.</li><li>Any approved refund will be processed in accordance with applicable payment-provider timelines and legal requirements.</li></ul>
<h2>3. Cancellation of Cash on Delivery (COD) Orders</h2>
<p>For COD orders, a <strong>20% advance payment of the total order value</strong> is required to confirm the order.</p>
<ul><li>Customers may request cancellation before the order is processed or dispatched.</li><li>Once the order has been processed or dispatched, cancellation may not be possible.</li><li>Any refund or adjustment of the advance payment will be handled according to the applicable cancellation terms and legal requirements.</li></ul>
<p>Customers are requested to place COD orders only when they are certain about their purchase.</p>
<h2>4. Orders That Have Already Been Dispatched</h2>
<p>Once an order has been handed over to our courier partner, cancellation may not be possible.</p>
<p>Customers are requested to contact us for assistance if they have concerns about an order that has already been dispatched.</p>
<p>Please note that our <a href="/pages/returns">Return &amp; Exchange Policy</a> applies after delivery. We do not accept routine product returns, and exchanges are permitted only for eligible cases involving damaged or incorrect products, subject to our policy and applicable law.</p>
<h2>5. Order Changes</h2>
<p>If you wish to change your delivery address, contact number, or other order details, please contact us as soon as possible.</p>
<p>Changes may be accommodated before processing or dispatch, subject to feasibility and confirmation from our team.</p>
<p>Once an order has been dispatched, changes may not be possible.</p>
<h2>6. Cancellation by Tarun Silk House</h2>
<p>Tarun Silk House reserves the right to cancel an order in circumstances such as:</p>
<ul><li>The ordered product is unavailable.</li><li>Incorrect pricing or product information is identified.</li><li>Payment cannot be verified.</li><li>The order appears fraudulent or contains inaccurate information.</li><li>Delivery to the provided address is not feasible.</li></ul>
<p>If a prepaid order is cancelled by us after payment has been received, any applicable refund will be processed in accordance with applicable law.</p>
<p>Customers will be informed of cancellations where reasonably possible.</p>
<h2>7. Refund Processing</h2>
<p>Where a cancellation is approved and a refund is due, we will initiate the refund through the applicable payment method.</p>
<p>The time taken for the refunded amount to appear in the customer's account may depend on the payment provider or bank.</p>
<p>Any refund will be handled in accordance with applicable law and the terms communicated at the time of purchase.</p>
<h2>8. How to Request a Cancellation</h2>
<p>To request an order cancellation, please contact us using the details below.</p>
<p>Please provide:</p>
<ul><li>Your order number.</li><li>Your full name.</li><li>Your registered contact number.</li><li>The reason for cancellation.</li></ul>
<p>Our team will review your request and inform you whether the cancellation can be accommodated.</p>
<h2>9. Contact Us</h2>
<p>For cancellation requests or assistance with an existing order, please contact:</p>
<p><strong>Business Name:</strong> Tarun Silk House<br><strong>Phone / WhatsApp:</strong> <a href="tel:+919128285757">9128285757</a> (<a href="https://wa.me/919128285757">WhatsApp</a>)<br><strong>Email:</strong> <a href="/pages/contact">Please contact us through our official business email address.</a></p>
<p>We will do our best to assist you promptly.</p>
<p>Thank you for choosing <strong>Tarun Silk House</strong>.</p>
<p><strong>Tarun Silk House – Tradition, Elegance &amp; Trust.</strong></p>`,
  },
  {
    slug: 'about',
    title: 'About Us',
    body: `<h2>Tarun Silk House – A Tradition of Elegance</h2>
<p>Welcome to <strong>Tarun Silk House</strong>, where tradition meets timeless elegance.</p>
<p>At Tarun Silk House, we believe that every saree tells a story of culture, craftsmanship, and beauty. Our passion is to bring you beautiful sarees that celebrate India's rich textile heritage while making every occasion more special.</p>
<p>Based in Dharmavaram, Andhra Pradesh, we take pride in offering sarees that reflect traditional artistry, elegant designs, and the beauty of Indian ethnic wear.</p>
<h2>Our Story</h2>
<p>Tarun Silk House was built on a love for sarees and a passion for preserving the beauty of traditional Indian textiles. Our aim is to make beautiful sarees accessible to customers who appreciate quality, elegance, and timeless designs.</p>
<p>We work closely with weavers and suppliers to bring you carefully selected sarees that combine traditional craftsmanship with styles suitable for weddings, festivals, celebrations, and everyday elegance.</p>
<h2>Our Collection</h2>
<p>At Tarun Silk House, we offer a thoughtfully selected collection of sarees for different occasions and preferences.</p>
<p>From rich traditional designs to elegant contemporary styles, our collection is curated for women who love the grace and beauty of Indian ethnic wear.</p>
<p>Whether you are shopping for a wedding, a festive celebration, a special occasion, or a meaningful gift, we aim to help you find a saree that makes you feel beautiful and confident.</p>
<h2>Our Commitment to Quality</h2>
<p>We understand that choosing a saree is special. That is why we strive to provide clear product information, carefully handle every order, and pack each saree with attention and care.</p>
<p>Our commitment is to offer:</p>
<ul><li>Beautifully selected sarees.</li><li>Quality-conscious sourcing.</li><li>Carefully packed orders.</li><li>Clear communication and customer support.</li><li>A convenient and reliable shopping experience.</li></ul>
<h2>Our Customers, Our Pride</h2>
<p>The trust and love of our customers inspire us every day. From first-time buyers to returning customers, every order is important to us.</p>
<p>We are grateful to everyone who chooses Tarun Silk House and becomes part of our growing journey.</p>
<h2>Our Vision</h2>
<p>Our vision is to bring the beauty of traditional Indian sarees to customers across India and beyond, while building a brand known for elegance, quality, and trust.</p>
<p>We want every customer to experience the joy of wearing a saree that celebrates tradition and creates beautiful memories.</p>
<h2>Thank You for Choosing Us</h2>
<p>Thank you for being a part of the Tarun Silk House family. Your support encourages us to continue sharing the beauty of Indian sarees with the world.</p>
<p><a href="/shop">Explore our collection</a> and find a saree that speaks to your style and tradition.</p>
<p><strong>Tarun Silk House – Tradition Woven with Elegance.</strong></p>`,
  },
  {
    slug: 'saree-care',
    title: 'Saree Care Guide',
    body: `<h2>Preserve the Beauty of Your Pattu Sarees</h2>
<p>At Tarun Silk House, we believe every saree deserves special care. Pattu sarees are treasured for their rich texture, beautiful zari work, and timeless elegance. With proper care and storage, you can preserve their beauty for years to come.</p>
<p>Follow these simple tips to keep your precious sarees looking beautiful.</p>
<h2>1. Washing Instructions</h2>
<ul><li><strong>Dry cleaning is recommended</strong> for pure silk and traditional Pattu sarees, especially those with zari work.</li><li>Avoid machine washing, as it may damage the silk fibres, zari, and delicate weaving.</li><li>Do not use strong detergents, bleach, or harsh cleaning chemicals.</li><li>Avoid soaking your saree in water for long periods.</li><li>Always follow the care instructions provided with your saree.</li></ul>
<h2>2. Drying Your Saree</h2>
<ul><li>Avoid drying your saree under direct sunlight, as it may cause fading or discolouration.</li><li>Do not wring or twist the saree to remove water.</li><li>If the care label permits gentle hand washing, allow excess water to drain naturally.</li><li>Dry the saree in a shaded, well-ventilated area.</li></ul>
<h2>3. Ironing Instructions</h2>
<ul><li>Use a low-temperature silk setting when ironing is suitable for the fabric.</li><li>Place a clean cotton cloth over the saree before ironing.</li><li>Avoid direct contact between a hot iron and the zari, embroidery, or decorative work.</li><li>Do not spray water directly onto the saree while ironing.</li><li>When in doubt, use a professional saree-care service.</li></ul>
<h2>4. Proper Storage</h2>
<ul><li>Store your Pattu sarees in a clean, dry, and moisture-free place.</li><li>Wrap the saree in a soft, breathable cotton or muslin cloth.</li><li>Avoid storing silk sarees in direct sunlight or damp cupboards.</li><li>Refold your sarees periodically and change the fold lines to help prevent permanent creases.</li><li>Avoid hanging heavy Pattu sarees for extended periods, as their weight may strain the fabric.</li></ul>
<h2>5. Protecting Zari Work</h2>
<ul><li>Handle zari sarees gently to avoid snagging or damaging the decorative threads.</li><li>Keep them away from perfumes, deodorants, sprays, and harsh chemicals.</li><li>Avoid rubbing the zari against rough surfaces.</li><li>Store zari-rich sarees separately from items that may cause friction or discolouration.</li></ul>
<h2>6. After Wearing Your Saree</h2>
<ul><li>Allow your saree to air out in a shaded, well-ventilated area before storing it.</li><li>Make sure it is completely dry before folding and putting it away.</li><li>Avoid storing a saree with moisture, perspiration, or stains.</li><li>For stains, seek professional cleaning instead of rubbing the affected area.</li></ul>
<h2>7. Long-Term Care</h2>
<ul><li>Take your Pattu sarees out of storage occasionally to air them in a shaded area.</li><li>Keep them away from moisture, excessive heat, and direct sunlight.</li><li>Use clean, breathable fabric for wrapping rather than storing them in airtight plastic bags for long periods.</li><li>For expensive, antique, or heavily embellished sarees, consult a professional silk-care specialist.</li></ul>
<h2>A Note from Tarun Silk House</h2>
<p>Every saree is special, and proper care helps preserve its beauty and elegance.</p>
<p><strong>Our Recommendation:</strong> For pure silk, Pattu, and zari-rich sarees, professional dry cleaning is generally the safest choice. Always check the individual saree's care instructions before washing or ironing.</p>
<p>Thank you for choosing Tarun Silk House.</p>
<p><strong>Tarun Silk House – Tradition Woven with Elegance.</strong></p>`,
  },
];

/** Replace older saved copies once. Keeps the previous text, and never overwrites later admin edits. */
export async function installPolicies() {
  const key = 'store_policies_20270102';
  await prisma.$transaction(async (tx) => {
    if (await tx.setting.findUnique({ where: { key } })) return;
    const old = await tx.page.findMany({
      where: { slug: { in: policies.map((p) => p.slug) } },
      select: { slug: true, title: true, body: true, seoTitle: true },
    });
    await tx.setting.create({ data: { key, value: { old } } });
    for (const { slug } of old) {
      const { title, body } = policies.find((p) => p.slug === slug)!;
      await tx.page.update({ where: { slug }, data: { title, body, seoTitle: null } });
    }
  });
  bump();
}
