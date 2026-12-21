# Coverage

|Area|Screen|API|Collection / kind|Permission|Test|
|---|---|---|---|---|---|
|Onboarding|Register society|POST /api/register|societyentries admin|Provisioning code|API + browser|
|Access|Sign in and out|POST /api/login and /api/logout|societyentries login/logout|Account|API + browser|
|Overview|Workspace|GET /api/workspace|societyentries by tenant|Member|API + browser|
|Properties|Units|POST /api/entries|societyentries unit|Admin writes, members read|API + browser|
|Communication|Notices|POST /api/entries|societyentries notice|Admin writes, members read|API + browser|
|Access|Members|POST /api/entries|societyentries viewer|Admin|API|
|Audit|Activity|GET /api/workspace|societyentries by tenant|Admin|API + browser|
|Readiness|None|GET /healthz|MongoDB ping in production|Public|Local HTTP|

## Outstanding requirements by module

The following areas still require implementation or expansion and full acceptance tests. Only the operations above are implemented.

- 6. Multi-Tenant SaaS Architecture
- 7. Authentication and Authorization
- 8. Premium Enterprise UI/UX Requirements
- 9. Public Product Website
- 10. Super Admin Portal
- 11. Builder and Township Management
- 12. Society Dashboard
- 13. Property Master Management
- 14. Resident Management
- 15. Maintenance Billing Engine
- 16. Payment Management
- 17. Complete Accounting System
- 18. Expense Management
- 19. Purchase and Inventory Management
- 20. Visitor Management
- 21. Delivery and Parcel Management
- 22. Vehicle and Parking Management
- 23. Security Guard and Patrol Management
- 24. Material Gate Pass Management
- 25. Emergency and Incident Management
- 26. Complaint and Helpdesk Management
- 27. Asset Management
- 28. Preventive Maintenance and AMC
- 29. Clubhouse and Amenities
- 30. Staff and HR Management
- 31. Vendor and Contractor Management
- 32. Notice Board and Communication
- 33. Events and Festival Management
- 34. Committee and Governance Management
- 35. Document and Compliance Management
- 36. Community Marketplace
- 37. Move-in and Move-out Management
- 38. Resident Portal
- 39. Smart Infrastructure and IoT Platform
- 40. Smart Township Control Room
- 41. Automation Engine
- 42. Notification Center
- 43. Reports and Analytics
- 44. Settings and Master Configuration
- 45. Database Design
- 46. API Development Standards
- 47. Security Requirements
- 48. Audit Trail
- 49. Demo Data and Demonstration Mode
- 50. SaaS Subscription Plans

## Additional tested coverage

|Area|Screen|API|Collection / kind|Permission|Test|
|---|---|---|---|---|---|
|Provisioning|Service startup|GET /healthz, npm run db:init|societyentries, four indexes|Database user|MongoDB 8 repeat initialization|
|Recovery|Forgot password, Use email code|POST /api/recover, /api/redeem|admin, viewer, security|Verified address for recovery and single-use email code for redemption|API including concurrent redemption|
|Account|Security|GET and POST /api/security|login, logout, security|Self only|API and browser|
|Invitations|Members, Use email code|POST /api/security, /api/redeem|viewer|Society admin and invited recipient|API and browser|
|Permissions|Manage access|POST /api/security, /api/entries|viewer, security|Admin grants notice and unit writes separately|API and browser|
