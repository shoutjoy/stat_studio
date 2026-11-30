expressions <- parse(file = "temp/data-export-smoke.R", encoding = "UTF-8")
for (expression in expressions) {
  if (is.call(expression) && identical(expression[[1]], as.name("<-")) &&
      as.character(expression[[2]]) %in% c("data_headers", "data_rows", "metadata_rows")) {
    eval(expression)
  }
}
stopifnot(identical(data_rows[[1]][[1]], 0),
          identical(data_rows[[1]][[2]], "=1+1"),
          isTRUE(data_rows[[1]][[3]]),
          is.na(data_rows[[1]][[4]]),
          identical(data_rows[[1]][[5]], 1.25))
cat("PASS: R syntax and typed data literals; no packages installed or Google calls made\n")
