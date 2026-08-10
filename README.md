### Improvements
- Use a global logger or logging system
- Implement short-lived access tokens with refresh-tokens
- Make timestamps and dates timezone aware in order to be able to accurately filter or find cutomer data based on the timezone they are operating from

### Assumptions
- lineItems is a sub-schema because line items will most likely always be tied to their orders. 