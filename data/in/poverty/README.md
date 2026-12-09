# India poverty lines (hand-entered)

`in_poverty_line.csv`: all-India poverty lines, rupees per person per month, rural and urban, by expert group, as published, plus two later price updates by others. Entered by hand on 9 Dec 2026; no pipeline source reads or writes it. Update by hand when a new official line or a new update is published, then reload the dataset `in_poverty_line` on the India dashboard.

- `lak`: Planning Commission lines on the 1993 Expert Group (Lakdawala) method, 1973-74 to 2004-05. Official.
- `ten`: Expert Group 2009 (Tendulkar), 2004-05, 2009-10, 2011-12. The last official lines.
- `ran`: Expert Group 2014 (Rangarajan), 2009-10 and 2011-12. Not adopted by the government.
- `sbi`: SBI Research's update of the Tendulkar line to 2022-23 and 2023-24. Not official.
- `rd`: C. Rangarajan and S. Mahendra Dev's update of the Rangarajan line to 2022-23 and 2023-24. Not official.

`start_year` is the first calendar year of the survey year (1983 is the calendar year). Values were checked on 9 Dec 2026 against the Planning Commission's 22 July 2013 press note (2011-12) and against publications quoting the Planning Commission, the expert group reports, SBI Research, and Rangarajan and Dev.
