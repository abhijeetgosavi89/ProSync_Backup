export const TableSkeleton = () => {
  return (
    <>
      <div className="flex flex-col gap-4 p-0 bg-white">
        <div className="w-full bg-gray-300 rounded-lg border border-gray-100 animate-pulse">
          <div className="p-2 rounded-t-[5px] border-b border-gray-100 bg-gray-200 flex justify-between items-center">
            <div className="h-6 w-1/3 bg-gray-300 rounded"></div>
            <div className="flex gap-2">
              <div className="px-3 py-1 text-xs bg-gray-400 text-white rounded-md animate-pulse"></div>
            </div>
          </div>
          <div className="overflow-auto">
            <table className="w-full border-collapse">
              <thead>
                {[...Array(20)].map((_, i) => (
                  <tr key={i}>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-36">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-36">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                    <th className="p-2 bg-gray-200 border-b border-gray-200 text-sm text-gray-700 text-center w-24">
                      <div className="h-4 w-full bg-gray-300 rounded"></div>
                    </th>
                  </tr>
                ))}
              </thead>
            </table>
          </div>
        </div>
      </div>
    </>
  );
};

export const ExcelLoading = () => {
  // Number of rows and columns to simulate
  const rows = 30;
  const columns = 8;

  return (
    <div className="w-full overflow-hidden border border-gray-300 rounded shadow bg-white">
      {/* Header row */}
      <div className="flex border-b border-gray-300">
        {/* Corner cell */}
        <div className="w-12 h-8 flex-shrink-0 bg-gray-100 border-r border-gray-300"></div>

        {/* Column headers */}
        {Array.from({ length: columns }).map((_, index) => (
          <div
            key={`header-${index}`}
            className="flex-1 h-8 min-w-16 bg-gray-200 animate-pulse border-r border-gray-300 flex items-center justify-center"
          >
            <div className="w-6 h-3 bg-gray-300 rounded"></div>
          </div>
        ))}
      </div>

      {/* Table body */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={`row-${rowIndex}`} className="flex border-b border-gray-300">
          {/* Row header */}
          <div className="w-12 h-8 flex-shrink-0 bg-gray-200 animate-pulse border-r border-gray-300 flex items-center justify-center">
            <div className="w-6 h-3 bg-gray-300 rounded"></div>
          </div>

          {/* Cells */}
          {Array.from({ length: columns }).map((_, colIndex) => {
            // Vary the cell content width to make it look more natural
            const widthClass = ["w-1/2", "w-1/3", "w-2/3", "w-3/4", "w-1/4"][
              Math.floor(Math.random() * 5)
            ];

            return (
              <div
                key={`cell-${rowIndex}-${colIndex}`}
                className="flex-1 h-8 min-w-16 border-r border-gray-300 flex items-center px-2"
              >
                <div
                  className={`h-3 ${widthClass} bg-gray-200 animate-pulse rounded`}
                ></div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export const SkeletonLoader = ({ coloumns }) => {
  return (
    <div className="animate-pulse">
      {/* Header skeleton */}

      {/* Content skeleton */}
      <div className="space-y-3">
        {/* Rows */}
        {[...Array(coloumns)].map((item, i) => (
          <div key={i} className="flex space-x-4">
            {/* First column - smaller */}
            <div className="h-6 bg-gray-200 rounded w-1/6"></div>

            {/* Second column - medium */}
            <div className="h-6 bg-gray-200 rounded w-1/4"></div>

            {/* Multiple data columns */}
            <div className="flex-1 grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((cell) => (
                <div key={cell} className="h-6 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
